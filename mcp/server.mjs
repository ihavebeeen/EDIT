// Optional loopback-only companion. It relays bounded requests to a specifically paired browser tab.
// No drafts, assets or tokens are written to disk.
import http from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import * as z from "zod/v4";

const port = 8787;
const bridgeToken = process.env.CAROUSEL_BRIDGE_TOKEN || randomBytes(32).toString("hex");
const mcpToken = process.env.CAROUSEL_MCP_TOKEN || randomBytes(32).toString("hex");
const trustTunnel = process.env.CAROUSEL_MCP_TRUST_TUNNEL === "1";
if (bridgeToken.length < 32 || mcpToken.length < 32) throw Error("Tokens must contain at least 32 characters.");
const origins = new Set(["https://ihavebeeen.github.io", ...(process.env.CAROUSEL_EDITOR_ORIGIN ? [process.env.CAROUSEL_EDITOR_ORIGIN] : [])]);
let paired = null, pending = null;
const validToken = (req, secret) => {
  const v = Buffer.from(req.headers.authorization || ""), expected = Buffer.from("Bearer " + secret);
  return v.length === expected.length && timingSafeEqual(v,expected);
};
function send(res,status,data) {
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
  res.end(JSON.stringify(data));
}
async function read(req) {
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>3_000_000)throw Error("Request too large");chunks.push(chunk);}
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}
function connected() { return paired && Date.now()-paired.seen < 5000; }
function abortPending(reason) {
  if(!pending)return;
  const p=pending;pending=null;clearTimeout(p.timer);p.resolve({ok:false,error:reason});
}
async function dispatch(action, args) {
  if(!connected())return {ok:false,error:"No paired editor. Open Carousel Studio → AI 명령 → MCP 연결, then connect."};
  if(pending)return {ok:false,error:"Another command is in progress. Retry after it finishes."};
  const timeout=action==="review"?60000:25000;
  return await new Promise(resolve=>{
    const job={id:randomBytes(16).toString("hex"),action,args,session:paired.id,claimed:false,deadline:Date.now()+timeout,resolve,timer:null};
    job.timer=setTimeout(()=>abortPending("Editor did not reply in time. If this was a write, get_editor_state before retrying."),timeout);
    pending=job;
  });
}
const target = {
  expectedDraftId:z.string().min(1).max(200).describe("draftId from get_editor_state"),
  expectedRevision:z.string().min(1).max(200).describe("revision from get_editor_state; refresh after edits"),
};
const opNames=["add_slide","duplicate_slide","delete_slide","move_slide","set_ratio","set_content","set_layout","set_slide_style","reset_style","set_field_style","offset_field","emphasize","add_text","add_shape","add_asset","set_photo","set_flags","set_layer","set_text","set_shape","delete_layer","duplicate_layer","align_layer","reorder_layer","auto_match","rename_draft","add_layers","move_layer","rename_layer","replace_asset","set_outline","stack_layers"];
const command=z.object({
  op:z.enum(opNames),slide:z.union([z.number().int().positive(),z.string()]).optional(),layer:z.union([z.number().int().positive(),z.string()]).optional(),
}).passthrough().describe("A single command. get_editor_state returns the full command guide and current IDs. Unknown fields and invalid values are rejected in the browser.");
const plan=z.object({version:z.literal(1),...target,commands:z.array(command).min(1).max(512)}).strict();
const output = r => ({content:[{type:"text",text:JSON.stringify(r)}],...(r.ok?{}:{isError:true})});
function makeMcp() {
  const server=new McpServer({name:"carousel-studio",version:"1.0.0"},{instructions:"Control the actively paired user's Carousel Studio editor. First call get_editor_state for draft/revision and command guide. Search existing assets before placing them. Preview commands before applying. Never claim edits succeeded without a successful tool result. apply_edit_plan requires explicit local write enablement; otherwise return the plan for manual review."});
  server.registerTool("get_editor_state",{description:"Read the active draft, slide and layer IDs, styles, selected slide, current revision and command syntax. No image blobs are returned.",inputSchema:{},annotations:{readOnlyHint:true,openWorldHint:false}},async()=>output(await dispatch("state",{})));
  server.registerTool("search_editor_assets",{description:"Search the paired browser's visible asset catalog (file name/category); includes draft photos; returns up to 500 existing asset IDs.",inputSchema:{query:z.string().max(200).default("")},annotations:{readOnlyHint:true,openWorldHint:false}},async args=>output(await dispatch("assets",args)));
  server.registerTool("preview_edit_plan",{description:"Validate an atomic edit plan against the current local draft without saving any changes. Use the exact current draftId and revision from get_editor_state.",inputSchema:{plan},annotations:{readOnlyHint:true,openWorldHint:false}},async args=>output(await dispatch("preview",args)));
  server.registerTool("review_editor_slide",{description:"Render a single current slide, or a slide from an uncommitted edit plan. Returns actual text measurements and warnings; returns a 540px PNG only if the paired user enabled image sharing.",inputSchema:{slide:z.number().int().min(1).max(100),plan:plan.optional()},annotations:{readOnlyHint:true,openWorldHint:false}},async args=>{
    const result=await dispatch("review",args);
    const {png,...rest}=result;
    return {content:[{type:"text",text:JSON.stringify(rest)},...(typeof png==="string"?[{type:"image",data:png,mimeType:"image/png"}]:[])],...(result.ok?{}:{isError:true})};
  });
  server.registerTool("apply_edit_plan",{description:"Apply a validated plan as one undoable edit to the active draft. Requires local user write approval (AI automatic apply enabled). Use current draftId and revision; refresh after each success.",inputSchema:{plan},annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:false,openWorldHint:false}},async args=>output(await dispatch("apply",args)));
  return server;
}
const allowedHosts=new Set(["127.0.0.1:"+port,"localhost:"+port,"[::1]:"+port]);
const server=http.createServer(async(req,res)=>{
  try{
    // Block DNS rebinding and arbitrary browser origins.
    if(!allowedHosts.has(req.headers.host))return send(res,403,{error:"Invalid host"});
    const path=new URL(req.url,"http://127.0.0.1:"+port).pathname;
    if(path.startsWith("/bridge/")){
      const origin=req.headers.origin;
      if(!origin||!origins.has(origin))return send(res,403,{error:"Editor origin not allowed"});
      res.setHeader("Access-Control-Allow-Origin",origin);
      res.setHeader("Vary","Origin");
      res.setHeader("Access-Control-Allow-Methods","POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers","Authorization, Content-Type");
      res.setHeader("Access-Control-Allow-Private-Network","true");
      if(req.method==="OPTIONS"){res.writeHead(204);return res.end();}
      if(req.method!=="POST"||!validToken(req,bridgeToken))return send(res,401,{error:"Invalid bridge token"});
      const body=await read(req);
      if(!body||typeof body.session!=="string"||!/^[a-f0-9-]{36}$/i.test(body.session))return send(res,400,{error:"Invalid session"});
      if(path==="/bridge/poll"){
        if((connected()||pending)&&paired?.id!==body.session)return send(res,409,{error:"Another editor is already connected. Disconnect it first."});
        if(paired?.id!==body.session){abortPending("Editor changed");paired={id:body.session,seen:Date.now()};}
        paired.seen=Date.now();
        const job=pending&&!pending.claimed&&pending.session===body.session?pending:null;
        if(job)job.claimed=true;
        return send(res,200,{job:job?{id:job.id,action:job.action,args:job.args,deadline:job.deadline}:null});
      }
      if(paired?.id!==body.session)return send(res,409,{error:"Editor is not paired"});
      if(path==="/bridge/disconnect"){paired=null;abortPending("Editor disconnected");return send(res,200,{ok:true});}
      if(path==="/bridge/result"){
        if(!pending||pending.session!==body.session||pending.id!==body.id||!pending.claimed)return send(res,409,{error:"Unknown or expired job"});
        if(typeof body.result?.ok!=="boolean")return send(res,400,{error:"Invalid result"});
        const job=pending;pending=null;clearTimeout(job.timer);job.resolve(body.result);
        return send(res,200,{ok:true});
      }
      return send(res,404,{error:"Unknown bridge endpoint"});
    }
    if(path!=="/mcp")return send(res,404,{error:"Not found"});
    if(req.headers.origin)return send(res,403,{error:"Browser origins not allowed for MCP"});
    if(!trustTunnel&&!validToken(req,mcpToken))return send(res,401,{error:"MCP bearer token required"});
    if(req.method!=="POST")return send(res,405,{jsonrpc:"2.0",error:{code:-32000,message:"Method not allowed"},id:null});
    const body=await read(req);
    const mcp=makeMcp();
    const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
    res.on("close",()=>{void transport.close();void mcp.close();});
    await mcp.connect(transport);
    await transport.handleRequest(req,res,body);
  }catch(e){
    if(!res.headersSent)send(res,400,{error:"Invalid request"});
    else if(!res.writableEnded)res.end();
  }
});
server.listen(port,"127.0.0.1",()=>{
  console.log("Carousel Studio MCP companion (local only)\nMCP endpoint: http://127.0.0.1:8787/mcp");
  console.log("Browser pairing token: "+bridgeToken);
  console.log(trustTunnel?"MCP auth: trusted private tunnel mode; NEVER expose publicly.":"MCP bearer token: "+mcpToken);
  console.log("Open https://ihavebeeen.github.io/EDIT/ → AI 명령 → MCP 연결. Keep the tab and this process open.");
});

