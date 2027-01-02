import {
  useState,
  useMemo,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  type ReactNode,
  type CSSProperties,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MousePointer2, Hand, Minus, PanelLeft, PanelRightClose, PanelLeftClose, Square, Rows3, ZoomIn, ZoomOut, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, AlignStartVertical, AlignCenterVertical, AlignEndVertical,
  CloudOff, CloudDownload,
  Copy,
  Download,
  FileText,
  FolderOpen,
  Grid2X2,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Plus,
  Redo2,
  RotateCcw,
  Settings2,
  Trash2,
  Undo2,
  Upload,
  X,
  GripVertical,
  Menu,
  Maximize,
  CheckCircle2,
  LoaderCircle,
  FileImage,
  Pencil,
  Shapes,
  Sparkles, Type, Share2, ScanLine, Lock, Unlock, Eye, EyeOff, Clipboard, FlipHorizontal2, FlipVertical2, Link2, Unlink2, Scissors, PanelRight, ChevronsUp, ChevronsDown,
} from "lucide-react";
import type {
  Draft,
  TemplateRef,
  Slide,
  Selection,
  Media,
  AssetCatalog,
  AssetMeta,
  ImportMode,
  Point,
  ShapeKind,
  SlideStyle,
  Field,
  FloatingElement, AlignTarget, TextRange, ImageLayer,
} from "./types/schema";
import { blankSlide, newDraft, uid, legacyCrop, isImageLayer } from "./types/schema";
import * as cmd from "./store/commands";
import { buildPlan, editorState, searchAssets, AI_COMMAND_GUIDE, AI_PLAN_EXAMPLE, type PlanPreview } from "./lib/aiCommands";
import { useMcpBridge, type BridgeJob } from "./lib/mcpBridge";
import AiCommandPanel, { type PreviewInfo } from "./components/AiCommandPanel";
import * as db from "./lib/db";
import { sampleDraft, parseScript } from "./lib/sample";
const fileName = (i: number) => String(i + 1).padStart(2, "0") + ".png";
import SlideCanvas, { type CanvasHandlers } from "./components/SlideCanvas";
import SlideThumb from "./components/SlideThumb";
import PhotoThumbnail from "./components/PhotoThumbnail";
import { sameJson } from "./lib/jsonEqual";
import AssetLibrary, { ShapeLibrary } from "./components/AssetLibrary";
import TemplateLibrary from "./components/TemplateLibrary";
import CompositionReview from "./components/CompositionReview";
import ScriptWorkspace, {BatchStyle} from "./components/ScriptWorkspace";
import {layerBlocks,groupLayers,ungroupLayers,renameLayer,slideTitle} from "./lib/workspaceTools";
import {presetPhotoPath} from "./lib/presetPhotography";
import { defaultThemeRef, themeName, type GalleryTheme, type ApplyMode } from "./lib/templateCatalog";
import { makePresetDraft, type PresetId } from "./lib/carouselPresets";
import { opinionPhoto, hasOpinionSlots } from "./lib/opinionLayout";
import PrivateCloudPanel from "./components/PrivateCloudPanel";
import { downloadPrivatePack, unpackPrivateRepositoryArchive, localPrivatePackReady, PRIVATE_PACK_INFO } from "./lib/privateCloud";
import { loadPenpotTemplate, importPenpotTemplates, savePersonalTemplate } from "./lib/penpotTemplates";
import TextInspector from "./components/TextInspector";
import type {CutoutPair} from "./components/CutoutStudio";
import type {EffectSource,EffectCommit} from "./components/EffectStudio";
import ImageEditStudio,{type ImageEditTab} from "./components/ImageEditStudio";
import {activeEffects,normalizeEffects,presetFor,type EffectStep,type PhotoEffectState} from "./lib/imageEffects";
import { rangeStyle } from "./lib/richText";
import { resolvedFieldStyle, fieldNames } from "./lib/textStyle";
import ShapeInspector from "./components/ShapeInspector";
import NumberScrub from "./components/NumberScrub";
import { parseExportRange } from "./lib/exportRange";
import ColorField, {DocumentColors} from "./components/ColorField";
import { shapeNames } from "./lib/shapeGeometry";
import {
  ASSET_DRAG_TYPE,
  expandFiles,
  prepareAsset,
  prepareBundledAssets,
  clipboardImages, clipboardImageUrl, readImageUrl,
  readDrop,
} from "./lib/assets";
import {
  LayoutPicker,
  layoutNames,
  Range,
  Section,
} from "./components/Controls";

type Change = (d: Draft) => Draft;
type CopiedLayer = { layer: FloatingElement; media?: Media; token: string };
const EDITABLE = "input,textarea,select,[contenteditable=true],[contenteditable=plaintext-only]";
const isEditing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || !!target.closest(EDITABLE));
const layerLabel = (l: FloatingElement, draft: Draft) =>
  l.name ?? (l.kind === "text" ? "텍스트 · " + (l.text || "빈 텍스트") :
  l.kind === "shape" ? shapeNames[l.shape.kind] + (l.shape.text ? " · " + l.shape.text : "") :
  draft.media.find(m => m.id === l.assetId)?.name ?? (l.frame ? "사진 프레임" : "이미지"));

type LeftTab = "slides" | "layers" | "media";
type MobilePane = "canvas" | LeftTab | "properties";
type EffectTarget={draftId:string;slideId:string;kind:"layer"|"photo";id?:string;assetId:string;sourceAssetId:string;source:EffectSource};
type CutoutTarget = {canTrimPair?:boolean;photoGeometry?:{x:number;y:number;width:number;height:number};draftId:string;slideId:string;slideNumber:number;initialTab:ImageEditTab;source?:EffectSource;replace?:{kind:"layer"|"photo";id?:string;assetId:string;sourceAssetId?:string}};
type RightTab = "design" | "edit";
type ExportFile = { blob: Blob; name: string; url: string; count:number; width:number; height:number };
const isAppleTouch = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
type SaveStatus = "loading" | "dirty" | "saving" | "saved" | "error";
function IconButton({
  title,
  onClick,
  children,
  disabled = false,
  active = false,
}: {
  title: string;
  onClick?: () => void;
  children: ReactNode;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      className={"icon-button" + (active ? " active" : "")}
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={"modal" + (wide ? " modal-wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <IconButton title="닫기" onClick={onClose}>
            <X size={20} />
          </IconButton>
        </div>
        {children}
      </div>
    </div>
  );
}
export default function App() {
  const [draft, setDraft] = useState<Draft | null>(null),
    draftRef = useRef<Draft | null>(null);
  const revisionRef=useRef("");
  const aiPreviewRef=useRef<{base:Draft;plan:PlanPreview}|null>(null);
  const [selectedId, setSelectedId] = useState(""),
    [selection, setSelection] = useState<Selection>(null),
    [urls, setUrls] = useState<Record<string, string>>({}),
    urlsRef = useRef<Record<string, string>>({});
  const [status, setStatus] = useState<SaveStatus>("loading"),
    [message, setMessage] = useState(""),
    [guides, setGuides] = useState(true),
    [leftTab, setLeftTab] = useState<LeftTab>("slides"),
    [mobilePane, setMobilePane] = useState<MobilePane>("canvas"),
    [rightTab, setRightTab] = useState<RightTab>("design"),
    [cutoutTarget,setCutoutTarget] = useState<CutoutTarget|null>(null),
    [effectTarget,setEffectTarget]=useState<EffectTarget|null>(null),
    [layerDragOver,setLayerDragOver] = useState<string|null>(null),
    [mediaTab, setMediaTab] = useState<"photos" | "assets" | "shapes">(
      "photos",
    ),
    [catalog, setCatalog] = useState<AssetCatalog>({ version: 1, assets: [] }),
    [assetStatus, setAssetStatus] = useState(""),
    [templateRevision, setTemplateRevision] = useState(0),
    [templateStartTab, setTemplateStartTab] = useState<"all"|TemplateRef["source"]>("all"),
    [templateStartRef,setTemplateStartRef] = useState<TemplateRef|undefined>(),
    [templateStartMode,setTemplateStartMode] = useState<ApplyMode>("new"),
    [privateCloudReady, setPrivateCloudReady] = useState(false),
    [canvasOver, setCanvasOver] = useState(false),
    [storageBlocked, setStorageBlocked] = useState(false),
    [aiStartTab,setAiStartTab]=useState<"plan"|"review">("plan"),
    [modal, setModal] = useState<"script" | "drafts" | "export" | "ai" | "templates" | "cloud" | "composition" | "batch" | "save-template" | null>(()=>new URLSearchParams(window.location.search).get("connect")==="1" ? "cloud" : null),
    [script, setScript] = useState(""),
    [draftList, setDraftList] = useState<Draft[]>([]),
    [exportScale, setExportScale] = useState<1 | 2>(1),
    [exportRange,setExportRange]=useState(""),[previewBeforeSave,setPreviewBeforeSave]=useState(false),[exportProgress,setExportProgress]=useState<{done:number;total:number;current?:number;cancelling?:boolean}|null>(null),
    [exportFile, setExportFile] = useState<ExportFile | null>(null),
    [busy, setBusy] = useState(""),
    [dragOver, setDragOver] = useState(false),
    [scale, setScale] = useState(0.23),
    [zoomMode, setZoomMode] = useState<"overview" | "focus" | "all" | "manual">("overview"),
    [seamless,setSeamless]=useState(false),
    [tool,setTool]=useState<"select"|"hand">("select"),
    [spacePan,setSpacePan]=useState(false),
    [isPanning,setIsPanning]=useState(false),
    [leftWidth,setLeftWidth]=useState(246),
    [rightWidth,setRightWidth]=useState(304),
    [leftCollapsed,setLeftCollapsed]=useState(false),
    [rightCollapsed,setRightCollapsed]=useState(false);
  const [multiIds,setMultiIds]=useState<string[]>([]);
  const [gridColumnChoice,setGridColumnChoice]=useState(0);
  const [viewMode,setViewMode]=useState<"strip"|"grid"|"free">("strip");
  const [freePositions,setFreePositions]=useState<Record<string,{x:number;y:number}>>({});
  useEffect(()=>{if(!draft?.id)return;try{setFreePositions(JSON.parse(localStorage.getItem("carousel-frame-layout:"+draft.id)||"{}"));}catch{setFreePositions({});}},[draft?.id]);
  const [treeExpanded,setTreeExpanded]=useState(true),[layerSearch,setLayerSearch]=useState(""),[collapsedGroups,setCollapsedGroups]=useState<Record<string,boolean>>({});
  const [renamingLayer,setRenamingLayer]=useState<string|null>(null),[renameText,setRenameText]=useState(""),[newGroupName,setNewGroupName]=useState("");
  const [personalName,setPersonalName]=useState(""),[personalScope,setPersonalScope]=useState<"all"|"current">("all");
  const [cropLayer,setCropLayer]=useState<{slideId:string;id:string}|null>(null);
  const exportAbort=useRef<AbortController|null>(null);
  const multiRef=useRef<string[]>([]);
  const scaleRef=useRef(scale), activeFrameRef=useRef(selectedId), selectionRef=useRef(selection);
  scaleRef.current=scale; activeFrameRef.current=selectedId; selectionRef.current=selection;
  const zoomAnchor=useRef<{id:string;u:number;v:number;x:number;y:number}|null>(null);
  const focusRequest=useRef<string|null>(null);
  const panRef=useRef<{id:number;x:number;y:number;scrollX:number;scrollY:number}|null>(null);
  const [richSelection, setRichSelection] = useState<{ draftId: string; slideId: string; kind: "field" | "layer"; id: string; range: TextRange } | null>(null);
  const [fitResult, setFitResult] = useState<{ id: string; size: number; overflow: boolean } | null>(null);
  const [hasCopiedLayer, setHasCopiedLayer] = useState(false);
  const copiedLayer = useRef<CopiedLayer | null>(null);
  const [history, setHistory] = useState({ undo: 0, redo: 0 }),
    undo = useRef<Draft[]>([]),
    redo = useRef<Draft[]>([]),
    catalogRef = useRef<AssetCatalog>({ version: 1, assets: [] }),
    importing = useRef(false),
    transaction = useRef<{ base: Draft; recorded: boolean } | null>(null),
    saving = useRef(0),
    active = useRef(true),
    fileInput = useRef<HTMLInputElement>(null),
    directImageInput=useRef<HTMLInputElement>(null),
    frameInput=useRef<HTMLInputElement>(null),
    frameTarget=useRef<{draftId:string;slideId:string;layerId:string}|null>(null),
    viewport = useRef<HTMLDivElement>(null),
    dragged = useRef<number | null>(null),
    draggedLayer=useRef<string|null>(null),
    inspectorScroll=useRef<HTMLDivElement>(null),
    saveTimer = useRef<number | undefined>(undefined);
  // iOS Safari's on-screen keyboard changes the visual, not layout, viewport.
  useEffect(() => {
    const visual = window.visualViewport;
    if (!visual) return;
    const resize = () => {
      const mobile = matchMedia("(max-width: 950px)").matches;
      if (mobile && visual.scale === 1) document.documentElement.style.setProperty("--mobile-app-height", visual.height + "px");
      else document.documentElement.style.removeProperty("--mobile-app-height");
    };
    resize();
    visual.addEventListener("resize", resize);
    window.addEventListener("resize", resize);
    return () => {
      visual.removeEventListener("resize", resize);
      window.removeEventListener("resize", resize);
      document.documentElement.style.removeProperty("--mobile-app-height");
    };
  }, []);
  useEffect(() => {
    return () => { if (exportFile) URL.revokeObjectURL(exportFile.url); };
  }, [exportFile]);
  function openLeft(tab: LeftTab) {
    setLeftTab(tab);
    setMobilePane(tab);
  }
  function mobileNavigate(pane: MobilePane) {
    if (mobilePane === pane) { setMobilePane("canvas"); return; }
    if (pane === "slides" || pane === "layers" || pane === "media") setLeftTab(pane);
    setMobilePane(pane);
  }
  const slide =
    draft?.slides.find((s) => s.id === selectedId) ?? draft?.slides[0];
  const index =
    draft && slide ? draft.slides.findIndex((s) => s.id === slide.id) : 0;
  const layers = slide?.floating ?? [];
  const photos = useMemo(() => draft?.media.filter((m) => m.source !== "asset") ?? [], [draft?.media]);
  const install = useCallback((d: Draft) => {
    revisionRef.current=uid();
    draftRef.current = d;
    setDraft(d);
  }, []);
  const updateHist = useCallback(() => {
    setHistory({ undo: undo.current.length, redo: redo.current.length });
  }, []);
  const begin = useCallback(() => {
    if (!transaction.current && draftRef.current)
      transaction.current = { base: draftRef.current, recorded: false };
  }, []);
  const end = useCallback(() => {
    transaction.current = null;
  }, []);
  const mutate = useCallback((fn: Change) => {
    const old = draftRef.current;
    if (!old) return;
    const result = fn(old);
    if (sameJson(result, old))
      return;
    const group = transaction.current;
    if (!group || !group.recorded) {
      undo.current = [...undo.current, group?.base ?? old].slice(-30);
      redo.current = [];
      if (group) group.recorded = true;
      updateHist();
    }
    install(cmd.stamp(result));
    setStatus("dirty");
  }, [install, updateHist]);
  function historyMove(back: boolean) {
    end();
    const from = back ? undo : redo,
      to = back ? redo : undo,
      old = draftRef.current;
    if (!old || !from.current.length) return;
    to.current = [...to.current, old].slice(-30);
    const next = from.current.pop()!;
    install(cmd.stamp(next));
    setStatus("dirty");
    setSelection(null);
    setRichSelection(null);
    updateHist();
  }
  function toast(text: string) {
    setMessage(text);
  }
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 3500);
    return () => clearTimeout(t);
  }, [message]);
  function changeUrls(next: Record<string, string>) {
    for (const u of Object.values(urlsRef.current))
      if (u && !Object.values(next).includes(u)) URL.revokeObjectURL(u);
    urlsRef.current = next;
    setUrls(next);
  }
  async function openDraft(d: Draft) {
    const next = await db.loadUrls(d);
    changeUrls(next);
    undo.current = [];
    redo.current = [];
    transaction.current = null;
    updateHist();
    install(d);
    setZoomMode("overview");setTool("select");setSpacePan(false);zoomAnchor.current=null;
    focusRequest.current=d.slides[0]?.id??null;activeFrameRef.current=d.slides[0]?.id??"";
    setSelectedId(d.slides[0]?.id ?? "");
    setSelection(null);
    setRichSelection(null);
    setLeftTab("slides");
    setMobilePane("canvas");
    setRightTab("design");
    setStatus("saved");
    try {
      localStorage.setItem("carousel-active", d.id);
    } catch {}
  }
  useEffect(() => {
    active.current = true;
    const initialUrl=new URL(window.location.href);
    if(initialUrl.searchParams.get("connect")==="1") { initialUrl.searchParams.delete("connect");window.history.replaceState(null,"",initialUrl.href); }
    const blocked = () => setStorageBlocked(true);
    window.addEventListener("carousel-storage-blocked", blocked);
    (async () => {
      try {
        navigator.storage?.persist?.().catch(() => false);
        const id = localStorage.getItem("carousel-active");
        // Avoid parsing every other saved draft on the normal startup path.
        let d = id ? await db.getDraft(id) : undefined;
        if(!d)d=(await db.listDrafts()).sort((a,b)=>b.updatedAt-a.updatedAt)[0];
        if (!d) {
          d = sampleDraft();
          await db.saveDraft(d);
        }
        importing.current = true;
        if (active.current) await openDraft(d);
        try {
          const stored = await db.listAssetCatalog();
          const initial = cmd.separateTemplateAssets(stored);
          if(initial!==stored)await db.commitAssetPack(initial,[],stored.assets.filter(cmd.isTemplateOnlyAsset).map(a=>a.id));
          setLibrary(initial);
          importing.current = true;
          const seeded = await prepareBundledAssets(
            new Set(initial.assets.map((a) => a.id)),
            setAssetStatus,
          );
          if (seeded.payloads.length) {
            const next = cmd.importAssetPack(
              initial,
              seeded.payloads.map((a) => a.meta),
              "append",
            );
            await db.commitAssetPack(next, seeded.payloads);
            setLibrary(next);
          }
          if (seeded.skipped)
            toast(
              "Penpot 에셋 " +
                seeded.skipped +
                "개를 불러오지 못했습니다. 새로고침하면 재시도합니다.",
            );
        } catch (e) {
          console.warn(e);
          toast(
            "기본 에셋을 불러오지 못했습니다. 새로고침으로 재시도할 수 있습니다.",
          );
        } finally {
          importing.current = false;
          setAssetStatus("");
        }
      } catch (e) {
        importing.current = false;
        console.error(e);
        const d = sampleDraft();
        install(d);
        setSelectedId(d.slides[0].id);
        setStatus("error");
        toast("로컬 저장소를 사용할 수 없습니다. 작업은 계속할 수 있습니다.");
      }
    })();
    return () => {
      active.current = false;
      window.removeEventListener("carousel-storage-blocked", blocked);
      Object.values(urlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);
  async function saveNow(d: Draft) {
    const seq = ++saving.current;
    setStatus("saving");
    try {
      await db.saveDraft(d);
      if (seq === saving.current && draftRef.current === d) setStatus("saved");
    } catch (e) {
      console.error(e);
      if (seq === saving.current) {
        setStatus("error");
        toast("저장 실패: 브라우저 저장 공간을 확인해 주세요.");
      }
    }
  }
  useEffect(() => {
    if (!draft) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void saveNow(draft), 800);
    return () => clearTimeout(saveTimer.current);
  }, [draft]);
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden" && draftRef.current)
        void db.saveDraft(draftRef.current).catch(() => {});
    };
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, []);
  useEffect(() => {
    if (draft && !draft.slides.some((s) => s.id === selectedId)) {
      setSelectedId(draft.slides[0].id);
      setSelection(null);
      setRichSelection(null);
    }
  }, [draft, selectedId]);
  const draftId = draft?.id, activeSlideId = slide?.id, slideCount=draft?.slides.length??0;
  const frameKey=JSON.stringify(draft?.slides.map(s=>s.id)??[]);
  const frameGap=seamless&&viewMode==="strip"?0:24;
  const gridCols=Math.max(1,Math.min(slideCount,gridColumnChoice||Math.ceil(Math.sqrt(slideCount))));
  const freePoint=(id:string,i:number)=>freePositions[id]??{x:(i%gridCols)*1140,y:Math.floor(i/gridCols)*((draft?.height??1350)+145)};
  const findFrame=useCallback((id:string)=>viewport.current?.querySelector<HTMLElement>(`[data-workspace-frame="${CSS.escape(id)}"]`),[]);
  function scrollFrameIntoView(id:string,center=false) {
    const el=viewport.current,frame=findFrame(id);
    if(!el||!frame)return;
    const f=frame.getBoundingClientRect(),v=el.getBoundingClientRect();
    if(center||f.left<v.left||f.right>v.right)el.scrollLeft+=(f.left+f.width/2)-(v.left+v.width/2);
    if(center||f.top<v.top||f.bottom>v.bottom)el.scrollTop+=(f.top+f.height/2)-(v.top+v.height/2);
  }
  function calcFit(mode:"overview"|"focus"|"all") {
    const el=viewport.current, d=draftRef.current;
    if(!el||!d)return .23;
    const narrow=el.clientWidth<580;
    const cols=gridCols;
    const n=mode==="focus"?1:viewMode!=="strip"?cols:mode==="all"?d.slides.length:Math.min(d.slides.length,narrow?2:3);
    const rows=mode==="focus"||viewMode==="strip"?1:Math.ceil(d.slides.length/cols);
    const pad=narrow?24:48;
    const w=Math.max(40,el.clientWidth-pad-frameGap*(n-1)),h=Math.max(50,el.clientHeight-40-30*rows-(rows-1)*frameGap);
    // Workspace scale is the actual pixel ratio, not a percentage of a hidden fit.
    return Math.min(1.5,Math.max(.025,Math.min(w/(1080*Math.max(1,n)),h/(d.height*rows))));
  }
  function fitView(mode:"overview"|"focus"|"all"){
    zoomAnchor.current=null;
    setZoomMode(mode);
    const next=calcFit(mode);
    setScale(next);
    if(mode==="focus"){focusRequest.current=activeFrameRef.current;requestAnimationFrame(()=>scrollFrameIntoView(activeFrameRef.current,true));}
    else {focusRequest.current=null;requestAnimationFrame(()=>{const el=viewport.current;if(el){el.scrollLeft=0;el.scrollTop=0;}});}
  }
  useLayoutEffect(()=>{
    if(!viewport.current||!draftId)return;
    const el=viewport.current;
    const resize=()=>{if(zoomMode!=="manual")setScale(calcFit(zoomMode));};
    resize();
    const ro=new ResizeObserver(resize);ro.observe(el);return()=>ro.disconnect();
  },[draftId,draft?.height,slideCount,zoomMode,frameGap,viewMode,gridCols]);
  useLayoutEffect(()=>{
    const el=viewport.current,anchor=zoomAnchor.current;
    if(el&&anchor){
      zoomAnchor.current=null;
      const canvas=findFrame(anchor.id)?.querySelector<HTMLElement>(".canvas-frame");
      if(canvas){const r=canvas.getBoundingClientRect();el.scrollLeft+=r.left+r.width*anchor.u-anchor.x;el.scrollTop+=r.top+r.height*anchor.v-anchor.y;}
    }
    if(focusRequest.current){
      const id=focusRequest.current;
      if(findFrame(id)){focusRequest.current=null;scrollFrameIntoView(id,zoomMode==="focus");}
    }
  },[scale,frameKey,selectedId,zoomMode,seamless]);
  const setActualZoom=useCallback((value:number,clientX?:number,clientY?:number)=>{
    const el=viewport.current;
    if(!el)return;
    const next=Math.min(2,Math.max(.025,value));
    if(Math.abs(next-scaleRef.current)<.00001)return;
    const r=el.getBoundingClientRect(),x=clientX??r.left+r.width/2,y=clientY??r.top+r.height/2;
    const frames=Array.from(el.querySelectorAll<HTMLElement>("[data-workspace-frame]"));
    const closest=frames.map(f=>({f,r:f.querySelector(".canvas-frame")!.getBoundingClientRect()})).sort((a,b)=>Math.abs(a.r.left+a.r.width/2-x)-Math.abs(b.r.left+b.r.width/2-x))[0];
    if(closest)zoomAnchor.current={id:closest.f.dataset.workspaceFrame!,u:(x-closest.r.left)/closest.r.width,v:(y-closest.r.top)/closest.r.height,x,y};
    setZoomMode("manual");setScale(next);scaleRef.current=next;
  },[]);
  useEffect(()=>{
    const el=viewport.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{
      if(e.ctrlKey||e.metaKey){e.preventDefault();setActualZoom(scaleRef.current*Math.exp(-e.deltaY*.0025),e.clientX,e.clientY);}
      else if(el.scrollWidth>el.clientWidth+2&&el.scrollHeight<=el.clientHeight+2&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();el.scrollLeft+=e.deltaY;}
    };
    el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);
  },[draftId,setActualZoom]);
  useEffect(()=>{
    const down=(e:KeyboardEvent)=>{
      if(isEditing(e.target)||modal||cutoutTarget||effectTarget||busy)return;
      if(e.code==="Space"){e.preventDefault();setSpacePan(true);return;}
      if(e.ctrlKey||e.metaKey||e.altKey)return;
      if(e.key.toLowerCase()==="v")setTool("select");
      if(e.key.toLowerCase()==="h")setTool("hand");
      if(e.key.toLowerCase()==="t"&&activeFrameRef.current){e.preventDefault();setTool("select");const id=uid(),sid=activeFrameRef.current;mutate(d=>cmd.addTextLayer(d,sid,id));selectFrameElement(sid,{kind:"layer",id});}
      if(e.key==="Escape"){setTool("select");setSpacePan(false);}
      if(e.key==="1"&&e.shiftKey){e.preventDefault();fitView("all");}
      if(e.key==="2"&&e.shiftKey){e.preventDefault();fitView("focus");}
      if(e.key==="+"||e.key==="="){e.preventDefault();setActualZoom(scaleRef.current*1.2);}
      if(e.key==="-"){e.preventDefault();setActualZoom(scaleRef.current/1.2);}
    };
    const up=(e:KeyboardEvent)=>{if(e.code==="Space")setSpacePan(false);};
    const blur=()=>{setSpacePan(false);setIsPanning(false);panRef.current=null;};
    window.addEventListener("keydown",down);window.addEventListener("keyup",up);window.addEventListener("blur",blur);
    return()=>{window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);window.removeEventListener("blur",blur);};
  },[modal,cutoutTarget,effectTarget,busy,frameGap,draftId,setActualZoom]);
  function panStart(e:ReactPointerEvent<HTMLDivElement>){
    if(e.button!==1&&!(e.button===0&&(tool==="hand"||spacePan)))return;
    e.preventDefault();e.stopPropagation();
    const el=e.currentTarget;panRef.current={id:e.pointerId,x:e.clientX,y:e.clientY,scrollX:el.scrollLeft,scrollY:el.scrollTop};
    try{el.setPointerCapture(e.pointerId);}catch{}setIsPanning(true);
  }
  function panMove(e:ReactPointerEvent<HTMLDivElement>){
    const p=panRef.current;if(!p||p.id!==e.pointerId)return;
    e.preventDefault();e.stopPropagation();e.currentTarget.scrollLeft=p.scrollX-(e.clientX-p.x);e.currentTarget.scrollTop=p.scrollY-(e.clientY-p.y);
  }
  function panEnd(e:ReactPointerEvent<HTMLDivElement>){
    if(panRef.current?.id!==e.pointerId)return;
    e.stopPropagation();panRef.current=null;setIsPanning(false);try{e.currentTarget.releasePointerCapture(e.pointerId);}catch{}
  }
  function resizeSide(e:ReactPointerEvent<HTMLDivElement>,side:"left"|"right"){
    e.preventDefault();const start=e.clientX,w=side==="left"?leftWidth:rightWidth,handle=e.currentTarget;
    try{handle.setPointerCapture(e.pointerId);}catch{}
    const move=(ev:PointerEvent)=>{const max=Math.max(210,Math.min(440,window.innerWidth-(side==="left"?rightCollapsed?0:rightWidth:leftCollapsed?0:leftWidth)-330));const next=Math.max(200,Math.min(max,w+(ev.clientX-start)*(side==="left"?1:-1)));(side==="left"?setLeftWidth:setRightWidth)(next);};
    const stop=()=>{handle.removeEventListener("pointermove",move);handle.removeEventListener("pointerup",stop);handle.removeEventListener("pointercancel",stop);};
    handle.addEventListener("pointermove",move);handle.addEventListener("pointerup",stop);handle.addEventListener("pointercancel",stop);
  }
  const selectFrameElement=useCallback((id:string,s:Selection,panel?:RightTab,keepMulti=false)=>{
    if(activeFrameRef.current!==id){end();activeFrameRef.current=id;setSelectedId(id);keepMulti=false;}
    if(!keepMulti){const next=s?.kind==="layer"?[s.id]:[];multiRef.current=next;setMultiIds(next);}
    setRichSelection(null);
    selectionRef.current=s;setSelection(s);
    setRightTab(s?(panel??"edit"):"design");
  },[end]);
  const pickFrameLayer=useCallback((frameId:string,layerId:string,extend:boolean)=>{
    const same=activeFrameRef.current===frameId;
    const current=same?multiRef.current:[];
    const next=extend?(current.includes(layerId)?current.filter(x=>x!==layerId):[...current,layerId]):current.includes(layerId)?current:[layerId];
    selectFrameElement(frameId,next.length?{kind:"layer",id:next.includes(layerId)?layerId:next[next.length-1]}:null,undefined,same);
    multiRef.current=next;setMultiIds(next);
    return next;
  },[selectFrameElement]);
  useEffect(()=>{if(!selection||selection.kind!=="layer"){if(multiRef.current.length){multiRef.current=[];setMultiIds([]);}}},[selection]);
  function selectSlide(id:string,focus=true){
    setTreeExpanded(true);end();selectFrameElement(id,null);
    if(focus){focusRequest.current=id;requestAnimationFrame(()=>scrollFrameIntoView(id,true));}
  }
  const selectElement=useCallback((s:Selection,panel?:RightTab)=>selectFrameElement(activeFrameRef.current,s,panel),[selectFrameElement]);
  useEffect(()=>{if(inspectorScroll.current)inspectorScroll.current.scrollTop=0;},[selectedId,rightTab,selection?.kind,selection?.kind==="layer"||selection?.kind==="field"?selection.id:undefined]);
  const rememberFrameRange=useCallback((id:string,target:{kind:"field"|"layer";id:string},range:TextRange)=>{
    if(!draftId||activeFrameRef.current!==id)return;
    setRichSelection(prev=>prev?.draftId===draftId&&prev.slideId===id&&prev.kind===target.kind&&prev.id===target.id&&sameJson(prev.range,range)?prev:{draftId,slideId:id,...target,range});
  },[draftId]);
  const canvasHandlers=useMemo<Record<string,CanvasHandlers>>(()=>{
    if(!draftId)return {};
    return Object.fromEntries((JSON.parse(frameKey) as string[]).map(id=>{
      // Each mounted frame owns its own command target for the life of the gesture.
      const edit=(fn:Change)=>{if(draftRef.current?.id===draftId)mutate(fn);};
      const handlers:CanvasHandlers={
        select:s=>selectFrameElement(id,s),pickLayer:(layerId,extend)=>pickFrameLayer(id,layerId,extend),begin,end,
        moveLayers:patches=>edit(d=>patches.reduce((state,p)=>cmd.updateFloatingElement(state,id,p.id,{x:p.x,y:p.y}),d)),
        field:(field,text)=>edit(d=>cmd.updateSlideContent(d,id,{[field]:text})),
        offset:(field,point)=>edit(d=>cmd.setElementOffset(d,id,field,point)),
        layer:(layerId,patch)=>edit(d=>cmd.updateFloatingElement(d,id,layerId,patch)),
        textRange:(target,range)=>rememberFrameRange(id,target,range),
        fitResult:(layerId,size,overflow)=>{if(activeFrameRef.current===id)setFitResult(prev=>prev?.id===layerId&&prev.size===size&&prev.overflow===overflow?prev:{id:layerId,size,overflow});},
        textLayer:(layerId,text)=>edit(d=>cmd.updateTextLayer(d,id,layerId,text)),
        photo:(x,y)=>edit(d=>cmd.updatePhoto(d,id,{x,y})),
        enterCrop:layerId=>{selectFrameElement(id,{kind:"layer",id:layerId});setCropLayer({slideId:id,id:layerId});},
        replacePhotoFrame:layerId=>{selectFrameElement(id,{kind:"layer",id:layerId});frameTarget.current={draftId,slideId:id,layerId};frameInput.current?.click();},
      };
      return [id,handlers];
    }));
  },[draftId,frameKey,mutate,selectFrameElement,pickFrameLayer,begin,end,rememberFrameRange]);
  function currentTextRange(kind: "field" | "layer", id: string) {
    const r=richSelection?.draftId===draft?.id&&richSelection?.slideId===slide?.id&&richSelection?.kind===kind&&richSelection.id===id?richSelection.range:null;
    return r&&r.end>r.start?r:null;
  }
  function createSlideFromTemplate() {
    if(defaultThemeRef(draftRef.current??undefined))openTemplateGallery("all",true);
    else createSlide();
  }
  function createSlide() {
    if (!slide) return;
    const s = blankSlide();
    mutate((d) => cmd.addSlide(d, slide.id, s));
    selectSlide(s.id);
  }
  function duplicate(id: string) {
    mutate((d) => cmd.duplicateSlide(d, id));
    const d = draftRef.current!;
    selectSlide(d.slides[d.slides.findIndex((s) => s.id === id) + 1].id);
  }
  function remove(id: string) {
    const old = draftRef.current!;
    if (old.slides.length === 1) {
      toast("슬라이드는 최소 1장 필요합니다.");
      return;
    }
    const i = old.slides.findIndex((s) => s.id === id);
    mutate((d) => cmd.deleteSlide(d, id));
    if (selectedId === id)
      selectSlide(
        draftRef.current!.slides[Math.min(i, old.slides.length - 2)].id,
      );
  }
  function moveSlide(i: number, to: number) {
    mutate((d) => cmd.reorderSlides(d, i, to));
  }
  function setLibrary(next: AssetCatalog) {
    catalogRef.current = next;
    setCatalog(next);
  }
  useEffect(() => {
    let live=true;
    localPrivatePackReady(catalog).then(ready=>{if(live)setPrivateCloudReady(ready);}).catch(()=>{});
    return()=>{live=false;};
  }, [catalog, templateRevision]);
  async function registerAssets(
    files: File[],
    mode: ImportMode,
    place = false,
    at?: Point,
    strict = false,
    targetSlideId?:string,
  ) {
    const current = draftRef.current,
      slideId = targetSlideId??slide?.id;
    if (!files.length || !current || !slideId) { if(strict)throw Error("작업실 준비 중입니다. 다시 시도해 주세요."); return; }
    if (importing.current) {
      if(strict)throw Error("기존 에셋 등록이 끝난 뒤 연결해 주세요.");
      toast("에셋을 등록하는 중입니다. 잠시 후 다시 시도하세요.");
      return;
    }
    importing.current = true;
    setBusy("에셋 읽는 중");
    try {
      // GitHub's authenticated repository archive is a ZIP of the manifest and
      // binary parts. Reassemble it locally; ordinary asset ZIPs stay unchanged.
      const imports=await Promise.all(files.map(f=>/^EDIT-assets-[\w.-]+\.zip$/i.test(f.name)?unpackPrivateRepositoryArchive(f,setBusy):f));
      const expanded = await expandFiles(imports, (m) => setBusy(m));
      const {skipped}=expanded;
      const items=expanded.items.filter(a=>!cmd.isOriginalDesignPhoto(a.path,a.stableId));
      const installedTemplates=await importPenpotTemplates(imports,setBusy);
      if(installedTemplates)setTemplateRevision(v=>v+1);
      let failed = skipped;
      const pack =
        files.length === 1
          ? files[0].name.replace(/\.zip$/i, "")
          : "로컬 에셋 " + new Date().toLocaleDateString("ko-KR");
      const payloads: db.AssetPayload[] = [];
      for (let i = 0; i < items.length; i++) {
        setBusy("에셋 등록 " + (i + 1) + " / " + items.length);
        try {
          payloads.push(await prepareAsset(items[i], pack));
        } catch (e) {
          console.warn(items[i].path, e);
          failed++;
        }
      }
      if (strict && (failed || !payloads.length)) throw Error("개인 팩 일부를 등록하지 못했습니다. 다시 시도해 주세요.");
      if (!payloads.length) {
        toast(installedTemplates ? installedTemplates+"개 Penpot 템플릿 등록 완료" : "등록 가능한 이미지가 없습니다. 기존 목록은 유지됩니다.");
        return;
      }
      const next = cmd.importAssetPack(
        catalogRef.current,
        payloads.map((p) => p.meta),
        mode,
      );
      await db.commitAssetPack(next, payloads);
      setLibrary(next);
      const live=draftRef.current;
      if(live?.id===current.id) {
        const relevant=new Set(live.media.map(m=>m.id));
        const newUrls={...urlsRef.current};
        let changed=false;
        for(const p of payloads) if(relevant.has(p.meta.id)) {
          newUrls[p.meta.id]=URL.createObjectURL(p.render); changed=true;
        }
        if(changed)changeUrls(newUrls);
      }
      if (
        place &&
        draftRef.current?.id === current.id &&
        draftRef.current.slides.some((s) => s.id === slideId)
      ) {
        const newUrls = { ...urlsRef.current };
        const placements = payloads.map((p, i) => ({
          p,
          id: uid(),
          point: at ? { x: at.x + i * 20, y: at.y + i * 20 } : undefined,
        }));
        for (const { p } of placements)
          newUrls[p.meta.id] = URL.createObjectURL(p.render);
        changeUrls(newUrls);
        mutate((d) =>
          placements.reduce(
            (state, { p, id, point }) =>
              cmd.placeAsset(state, slideId, p.meta, id, point),
            d,
          ),
        );
        selectFrameElement(slideId,{ kind: "layer", id: placements.at(-1)!.id });
      }
      openLeft("media");
      setMediaTab("assets");
      toast(
          payloads.filter(p=>!cmd.isTemplateOnlyAsset(p.meta)).length +
          "개 에셋 등록" +
          (place ? " 및 배치" : "") +
          (installedTemplates ? " · 템플릿 "+installedTemplates+"개" : "")+
          (failed ? " · " + failed + "개 제외" : ""),
      );
    } catch (e) {
      if(strict)throw e;
      console.error(e);
      toast(
        "에셋 등록 실패: " +
          (e instanceof Error ? e.message : "다시 시도해 주세요."),
      );
    } finally {
      importing.current = false;
      setBusy("");
    }
  }
  async function connectPrivateCloud(token:string) {
    if(importing.current || busy)throw Error("다른 등록 작업이 끝날 때까지 기다려 주세요.");
    const captured=draftRef.current;
    if(!captured)throw Error("작업실 준비 중입니다.");
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),120_000);
    importing.current=true;
    setBusy("개인 비공개 팩 연결 중");
    try {
      const {file}=await downloadPrivatePack(token,setBusy,controller.signal);
      importing.current=false;
      await registerAssets([file],"append",false,undefined,true);
      const complete=await localPrivatePackReady(catalogRef.current);
      if(!complete)throw Error("등록 수량을 확인하지 못했습니다. 다시 동기화해 주세요.");
      setPrivateCloudReady(true);
      toast(PRIVATE_PACK_INFO.assets+"개 에셋 · "+PRIVATE_PACK_INFO.slides+"장 디자인 등록 완료");
    } catch(e) {
      if(controller.signal.aborted)throw Error("연결 시간이 초과되었습니다. 다시 시도해 주세요.");
      throw e;
    } finally {
      window.clearTimeout(timeout);controller.abort();token="";
      importing.current=false;setBusy("");
    }
  }
  async function connectPrivateArchive(file:File) {
    if(importing.current||busy)throw Error("다른 등록 작업이 끝날 때까지 기다려 주세요.");
    importing.current=true;setBusy("개인 에셋 ZIP 확인 중");
    try {
      const unpacked=await unpackPrivateRepositoryArchive(file,setBusy);
      importing.current=false;
      await registerAssets([unpacked],"append",false,undefined,true);
    }finally{importing.current=false;setBusy("");}
    if(!await localPrivatePackReady(catalogRef.current))throw Error("개인 팩 등록 수량을 확인하지 못했습니다. 저장소 ZIP 또는 기존 개인 팩 ZIP을 선택해 주세요.");
    setPrivateCloudReady(true);
    toast(PRIVATE_PACK_INFO.assets+"개 에셋 · "+PRIVATE_PACK_INFO.slides+"장 디자인 등록 완료");
  }
  async function placeLibraryAsset(asset: AssetMeta, at?: Point, targetSlideId?:string) {
    const current = draftRef.current,
      slideId = targetSlideId??slide?.id;
    if (!current || !slideId) return;
    try {
      if (!urlsRef.current[asset.id]) {
        const blob = await db.getAssetBlob(asset.id);
        if (!blob) throw new Error("원본이 없습니다.");
        if (draftRef.current?.id !== current.id) return;
        changeUrls({
          ...urlsRef.current,
          [asset.id]: URL.createObjectURL(blob),
        });
      }
      const target=draftRef.current?.slides.find(s=>s.id===slideId);
      const opinion=target?.opinionLayout?opinionPhoto(target):undefined;
      if(at&&opinion&&!opinion.locked&&!opinion.hidden&&at.x>=opinion.x&&at.x<=opinion.x+opinion.width&&at.y>=opinion.y&&at.y<=opinion.y+opinion.height){
        mutate(d=>cmd.replaceImageLayer(d,slideId,opinion.id,{id:asset.id,name:asset.name,type:asset.type,width:asset.width,height:asset.height,source:"asset"}));
        selectFrameElement(slideId,{kind:"layer",id:opinion.id});return;
      }
      const id = uid();
      mutate((d) => cmd.placeAsset(d, slideId, asset, id, at));
      selectFrameElement(slideId,{ kind: "layer", id });
    } catch (e) {
      toast("에셋을 배치하지 못했습니다.");
      console.error(e);
    }
  }
  function addFreeText() {
    if (!slide) return;
    const id = uid();
    mutate(d => cmd.addTextLayer(d, slide.id, id));
    selectElement({ kind: "layer", id });
  }
  function addPhotoFrame() {
    if (!slide) return;
    const id=uid();mutate(d=>cmd.addPhotoFrame(d,slide.id,id));
    selectElement({kind:"layer",id});
  }
  function addPresetShape(kind: ShapeKind) {
    if (!slide) return;
    const id = uid();
    mutate((d) => cmd.addShape(d, slide.id, kind, id));
    selectElement({ kind: "layer", id });
  }
  function getDropPoint(e: DragEvent,frame:HTMLElement):Point|undefined{
    const element=frame.querySelector(".interactive.slide-canvas");if(!element)return;
    const box=element.getBoundingClientRect();
    return {x:Math.max(0,Math.min(1080,(e.clientX-box.left)*1080/box.width)),y:Math.max(0,Math.min(draftRef.current?.height??1350,(e.clientY-box.top)*(draftRef.current?.height??1350)/box.height))};
  }
  async function dropOnCanvas(e:DragEvent){
    const id=e.dataTransfer.getData(ASSET_DRAG_TYPE),asset=catalogRef.current.assets.find(a=>a.id===id&&a.visible);
    const remote=clipboardImageUrl(e.dataTransfer,true);
    if(!asset&&!e.dataTransfer.types.includes("Files")&&!remote)return;
    e.preventDefault();e.stopPropagation();setCanvasOver(false);
    const frame=(e.target as HTMLElement).closest<HTMLElement>("[data-workspace-frame]"),slideId=frame?.dataset.workspaceFrame;
    const hit=(e.target as HTMLElement).closest<HTMLElement>(".floating-layer")?.dataset.element;
    if(!frame||!slideId){toast("사진을 배치할 슬라이드 위에 놓아 주세요.");return;}
    const at=getDropPoint(e,frame),current=draftRef.current,target=current?.slides.find(s=>s.id===slideId);
    if(!target||!current)return;
    selectFrameElement(slideId,null);
    if(asset){await placeLibraryAsset(asset,at,slideId);return;}
    try{
      const local=await readDrop(e.dataTransfer),files=local.length?local:remote?[await readImageUrl(remote)]:[],opinion=target.opinionLayout?opinionPhoto(target):undefined;
      if(draftRef.current?.id!==current.id)return;
      const emptyFrame=target.floating.find(l=>l.id===hit&&isImageLayer(l)&&l.frame&&!l.locked&&!l.hidden&&(!l.assetId||!urlsRef.current[l.assetId]));
      if(emptyFrame&&files.length===1&&/\.(png|webp|jpe?g|avif|heic|heif)$/i.test(files[0].name)){await replaceLayerPhoto(files[0],{draftId:current.id,slideId,layerId:emptyFrame.id});return;}
      if(at&&opinion&&!opinion.locked&&!opinion.hidden&&files.length===1&&/\.(png|webp|jpe?g|avif|heic|heif)$/i.test(files[0].name)&&at.x>=opinion.x&&at.x<=opinion.x+opinion.width&&at.y>=opinion.y&&at.y<=opinion.y+opinion.height){
        await replaceLayerPhoto(files[0],{draftId:current.id,slideId,layerId:opinion.id});return;
      }
      if(files.some(f=>/\.zip$/i.test(f.name)))await registerAssets(files,"append",false,undefined,false,slideId);
      else if(files.every(f=>/\.svg$/i.test(f.name)))await registerAssets(files,"append",true,at,false,slideId);
      else await importCanvasImages(files,slideId,at);
    }catch{toast("이미지를 불러오지 못했습니다. 웹 이미지는 복사하거나 파일로 저장해 다시 시도하세요.");}
  }
  // Project-local media: no registration in the shared asset catalog and no panel switch.
  async function importCanvasImages(files:File[],slideId:string,point?:Point){
    const current=draftRef.current;if(!current||!current.slides.some(s=>s.id===slideId)||!files.length)return;
    const extensions:Record<string,string>={png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",gif:"image/gif",avif:"image/avif",heic:"image/heic",heif:"image/heif",bmp:"image/bmp"};
    const prepared:{media:Media;file:File;id:string}[]=[];let failed=0;
    const {imageDimensions}=await import("./lib/imageDimensions");
    for(const raw of files){
      try{if(/svg/i.test(raw.type)||/\.svg$/i.test(raw.name))throw Error("SVG");
        const type=raw.type.startsWith("image/")?raw.type:extensions[raw.name.split(".").at(-1)?.toLowerCase()??""];
        if(!type)throw Error("이미지 아님");const file=type===raw.type?raw:new File([raw],raw.name,{type});
        const media:Media={id:uid(),name:file.name,type,...await imageDimensions(file)};
        await db.saveBlob(media.id,file);prepared.push({media,file,id:uid()});
      }catch{failed++;}
    }
    if(!prepared.length){toast("지원되는 이미지 파일이 없습니다. PNG, JPG, WebP 등을 사용하세요.");return;}
    if(draftRef.current?.id!==current.id||!draftRef.current.slides.some(s=>s.id===slideId))return;
    changeUrls({...urlsRef.current,...Object.fromEntries(prepared.map(p=>[p.media.id,URL.createObjectURL(p.file)]))});
    end();mutate(d=>prepared.reduce((state,{media:m,id},i)=>{
      const ratio=Math.min(1,760/m.width,Math.min(d.height*.72,900)/m.height);
      const width=Math.max(1,Math.round(m.width*ratio)),height=Math.max(1,Math.round(m.height*ratio)),cx=(point?.x??540)+i*28,cy=(point?.y??d.height/2)+i*28;
      const x=Math.round(Math.max(0,Math.min(1080-width,cx-width/2))),y=Math.round(Math.max(0,Math.min(d.height-height,cy-height/2)));
      return cmd.addFloatingElement(cmd.addMedia(state,[m]),slideId,{kind:"image",id,assetId:m.id,name:m.name,x,y,width,height,rotation:0,opacity:1,lockAspect:true,crop:{fit:"contain",x:50,y:50,zoom:1}});
    },d));selectFrameElement(slideId,{kind:"layer",id:prepared.at(-1)!.id});
    toast(prepared.length+"개 이미지를 캔버스에 추가했습니다."+(failed?" · "+failed+"개 제외":""));
  }
  async function addFiles(files: FileList | File[], asLayer = false) {
    const current = draftRef.current,
      slideId = slide?.id;
    if (!current || !slideId || !files.length) return;
    const inferredTypes: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif", heic: "image/heic", heif: "image/heif" };
    const accepted = Array.from(files).flatMap(f => {
      if (/\.svg$/i.test(f.name) || /svg/i.test(f.type)) return [];
      if (f.type.startsWith("image/")) return [f];
      const type = inferredTypes[f.name.split(".").at(-1)?.toLowerCase() ?? ""];
      return type ? [new File([f], f.name, { type, lastModified: f.lastModified })] : [];
    });
    if (!accepted.length) {
      toast("PNG, JPG, WebP 등 로컬 이미지 파일을 선택하세요. (SVG 제외)");
      return;
    }
    try {
      const media: Media[] = [],
        next = { ...urlsRef.current };
      for (const file of accepted) {
        const { imageDimensions } = await import("./lib/imageDimensions");
        const size = await imageDimensions(file);
        const m = {
          id: uid(),
          name: file.name,
          type: file.type,
          ...size,
        };
        await db.saveBlob(m.id, file);
        next[m.id] = URL.createObjectURL(file);
        media.push(m);
      }
      if (draftRef.current?.id !== current.id) {
        for (const m of media) URL.revokeObjectURL(next[m.id]);
        return;
      }
      changeUrls(next);
      mutate((d) => cmd.addMedia(d, media));
      if (asLayer) {
        for (const m of media) addLayer(m, slideId);
      } else {
        openLeft("media");
        setMediaTab("photos");
        toast(media.length + "개의 사진을 추가했습니다.");
      }
    } catch (e) {
      console.error(e);
      toast("이미지를 불러오지 못했습니다. 지원되는 이미지인지 확인해 주세요.");
    }
  }
  async function replaceLayerPhoto(file:File, target: {draftId:string;slideId:string;layerId:string}) {
    if(!/\.(png|webp|jpe?g|avif|heic|heif)$/i.test(file.name)&&!file.type.startsWith("image/"))return toast("로컬 사진 파일을 선택해 주세요.");
    if(/svg/i.test(file.type)||/\.svg$/i.test(file.name)) return toast("SVG 대신 PNG 또는 JPG를 선택하세요.");
    try {
      const {imageDimensions}=await import("./lib/imageDimensions");
      const size=await imageDimensions(file),m:Media={id:uid(),name:file.name,type:file.type||"image/png",...size};
      await db.saveBlob(m.id,file);
      if(draftRef.current?.id!==target.draftId)return;
      changeUrls({...urlsRef.current,[m.id]:URL.createObjectURL(file)});
      mutate(d=>cmd.replaceImageLayer(d,target.slideId,target.layerId,m));
      selectFrameElement(target.slideId,{kind:"layer",id:target.layerId});
      toast("이미지를 교체했습니다.");
    }catch(e){console.error(e);toast("이미지 교체에 실패했습니다.");}
  }
  function applyMedia(m: Media) {
    if (!slide) return;
    const opinion=opinionPhoto(slide);
    if(selectedLayer&&isImageLayer(selectedLayer)){
      if(selectedLayer.locked||selectedLayer.hidden){toast("레이어 잠금 또는 숨김을 해제하세요.");return;}
      mutate(d=>cmd.replaceImageLayer(d,slide.id,selectedLayer.id,m));return;
    }
    if(slide.opinionLayout&&opinion){
      if(opinion.locked||opinion.hidden){toast("사진 레이어 잠금 또는 숨김을 해제하세요.");return;}
      mutate(d=>cmd.replaceImageLayer(d,slide.id,opinion.id,m));
      selectElement({kind:"layer",id:opinion.id});
      return;
    }
    if(slide.layout==="freeform"){addLayer(m);return;}
    mutate((d) => {
      const target = d.slides.find((s) => s.id === slide.id)!;
      const hasSlot = [
        "split-top",
        "split-bottom",
        "split-left",
        "split-right",
        "full-bg",
      ].includes(target.layout);
      return cmd.updatePhoto(
        hasSlot ? d : cmd.applyLayoutPreset(d, slide.id, "split-top"),
        slide.id,
        { assetId: m.id, x: 50, y: 50, zoom: 1 },
      );
    });
    selectElement({ kind: "photo" });
  }
  function addLayer(m: Media, target = slide?.id) {
    if (!target) return;
    const width = Math.min(420, m.width),
      height = Math.max(20, Math.round((width * m.height) / m.width));
    const h = Math.min(height, 500),
      w = Math.round((width * h) / height),
      id = uid();
    mutate((d) =>
      cmd.addFloatingElement(d, target, {
        id,
        assetId: m.id,
        photoEffects:m.photoEffects,
        x: Math.round((1080 - w) / 2),
        y: Math.round((d.height - h) / 2),
        width: w,
        height: h,
        rotation: 0,
        opacity: 1,
      }),
    );
    selectElement({ kind: "layer", id });
  }
  function styleChange(patch: Partial<SlideStyle>) {
    if (slide) mutate((d) => cmd.updateSlideStyle(d, slide.id, patch));
  }
  function layerChange(
    id: string,
    patch: Parameters<typeof cmd.updateFloatingElement>[3],
  ) {
    if (slide) mutate((d) => cmd.updateFloatingElement(d, slide.id, id, patch));
  }
  function photoChange(patch: Parameters<typeof cmd.updatePhoto>[2]) {
    if (slide) mutate((d) => cmd.updatePhoto(d, slide.id, patch));
  }
  const selectedLayer = selection?.kind === "layer" ? layers.find(l=>l.id===selection.id) : undefined;
  const layerType=selectedLayer?.kind==="text"?rangeStyle(selectedLayer.textStyle,selectedLayer.text,selectedLayer.marks,currentTextRange("layer",selectedLayer.id)):null;
  const fieldType=selection?.kind==="field"&&slide?rangeStyle(resolvedFieldStyle(slide,selection.id),slide.content[selection.id],slide.fieldMarks?.[selection.id],currentTextRange("field",selection.id)):null;

  const multiLayers=selectedLayer?layers.filter(l=>multiIds.includes(l.id)):[], movableLayers=multiLayers.filter(l=>!l.locked&&!l.hidden);
  const bulkBounds=movableLayers.length?{x:Math.min(...movableLayers.map(l=>l.x)),y:Math.min(...movableLayers.map(l=>l.y)),right:Math.max(...movableLayers.map(l=>l.x+l.width)),bottom:Math.max(...movableLayers.map(l=>l.y+l.height))}:null;
  function moveBulk(dx:number,dy:number){
    if(!slide)return;
    mutate(d=>movableLayers.reduce((state,l)=>cmd.updateFloatingElement(state,slide.id,l.id,{x:l.x+dx,y:l.y+dy}),d));
  }
  function setBulkAxis(axis:"x"|"y",value:number){
    if(!slide)return;
    const ids=new Set(movableLayers.map(l=>l.id));
    mutate(d=>{
      const group=d.slides.find(s=>s.id===slide.id)?.floating.filter(l=>ids.has(l.id)&&!l.locked&&!l.hidden)??[];
      if(!group.length)return d;
      const delta=value-Math.min(...group.map(l=>l[axis]));
      return group.reduce((state,l)=>cmd.updateFloatingElement(state,slide.id,l.id,{[axis]:l[axis]+delta}),d);
    });
  }
  function alignBulk(axis:AlignTarget){
    if(!slide||!bulkBounds)return;
    const b=bulkBounds;
    mutate(d=>movableLayers.reduce((state,l)=>cmd.updateFloatingElement(state,slide.id,l.id,
      axis==="left"?{x:b.x}:axis==="right"?{x:b.right-l.width}:axis==="center-x"?{x:(b.x+b.right-l.width)/2}:axis==="top"?{y:b.y}:axis==="bottom"?{y:b.bottom-l.height}:{y:(b.y+b.bottom-l.height)/2}),d));
  }
  function distributeBulk(axis:"x"|"y"){
    if(!slide||!bulkBounds||movableLayers.length<3)return;
    const ordered=[...movableLayers].sort((a,b)=>a[axis]-b[axis]),size=axis==="x"?"width":"height";
    const span=(axis==="x"?bulkBounds.right:bulkBounds.bottom)-bulkBounds[axis],gap=(span-ordered.reduce((sum,l)=>sum+l[size],0))/(ordered.length-1);
    let position=bulkBounds[axis];
    const patches=ordered.map(l=>{const p={id:l.id,position};position+=l[size]+gap;return p;});
    mutate(d=>patches.reduce((state,p)=>cmd.updateFloatingElement(state,slide.id,p.id,{[axis]:p.position}),d));
  }
  function removeBulk(){
    if(!slide)return;
    mutate(d=>movableLayers.reduce((state,l)=>cmd.removeFloatingElement(state,slide.id,l.id),d));selectElement(null);
  }
  function currentEffectImage(){
    if(!draft||!slide)return;
    if(selectedLayer&&isImageLayer(selectedLayer)&&selectedLayer.assetId&&!selectedLayer.locked&&!selectedLayer.hidden)return {kind:"layer" as const,id:selectedLayer.id,assetId:selectedLayer.assetId,metadata:selectedLayer.photoEffects};
    if(selection?.kind==="photo"&&slide.photo.assetId)return {kind:"photo" as const,id:undefined,assetId:slide.photo.assetId,metadata:slide.photo.photoEffects};
  }
  async function effectSourceUrl(id:string){
    if(urlsRef.current[id])return urlsRef.current[id];
    const path=presetPhotoPath(id);if(path)return import.meta.env.BASE_URL+path;
    const blob=await db.getBlob(id)??await db.getAssetBlob(id);
    if(!blob)throw Error("효과 원본 사진이 없습니다.");
    return URL.createObjectURL(blob);
  }
  function closeImageEditor(){setCutoutTarget(null);setEffectTarget(null);}
  async function openEffects(){await openImageEditor("effects");}
  function applyEffectState(d:Draft,target:{slideId:string;kind:"layer"|"photo";id?:string;assetId:string},assetId:string,effect?:PhotoEffectState):Draft{
    return {...d,slides:d.slides.map(s=>s.id!==target.slideId?s:target.kind==="photo"?{...s,photo:{...s.photo,assetId,photoEffects:effect}}:{...s,floating:s.floating.map(l=>l.id===target.id&&isImageLayer(l)?{...l,assetId,photoEffects:effect}:l)})};
  }
  async function saveImageEffects(steps:EffectStep[],file?:File){
    const target=effectTarget;if(!target)throw Error("효과 작업실을 다시 열어 주세요.");
    const current=draftRef.current;if(!current||current.id!==target.draftId)throw Error("원래 초안이 변경되었습니다.");
    const check=()=>{const d=draftRef.current,s=d?.slides.find(s=>s.id===target.slideId),p=target.kind==="layer"?s?.floating.find((l):l is ImageLayer=>isImageLayer(l)&&l.id===target.id&&!l.locked&&!l.hidden):s?.photo;
      if(!d||d.id!==target.draftId||!p||p.assetId!==target.assetId)throw Error("원래 사진이 변경되었습니다.");};
    check();let media:Media|undefined;
    if(file){const {imageDimensions}=await import("./lib/imageDimensions");media={id:uid(),name:file.name,type:"image/png",...await imageDimensions(file)};await db.saveBlob(media.id,file);}
    check();
    const normalized=normalizeEffects(steps),effect:PhotoEffectState|undefined=normalized.length?{sourceAssetId:target.sourceAssetId,steps:normalized}:undefined;
    if(media)media={...media,photoEffects:effect};
    if(activeEffects(normalized).length&&!media)throw Error("효과 이미지 생성에 실패했습니다.");
    if(media&&file)changeUrls({...urlsRef.current,[media.id]:URL.createObjectURL(file)});
    end();mutate(d=>applyEffectState(media?cmd.addMedia(d,[media]):d,target,media?.id??target.sourceAssetId,effect));
    closeImageEditor();selectFrameElement(target.slideId,target.kind==="photo"?{kind:"photo"}:{kind:"layer",id:target.id!});toast(effect?"이미지 효과를 적용했습니다. 원본은 유지됩니다.":"이미지 효과를 제거했습니다.");
  }
  async function clearImageEffects(){
    const target=currentEffectImage(),current=draftRef.current,slideId=slide?.id;
    if(!target?.metadata||!current||!slideId)return;
    try{const sourceId=target.metadata.sourceAssetId,url=await effectSourceUrl(sourceId);
      const live=draftRef.current,page=live?.slides.find(s=>s.id===slideId),p=target.kind==="photo"?page?.photo:page?.floating.find(l=>l.id===target.id&&isImageLayer(l)&&!l.locked&&!l.hidden);
      if(live?.id!==current.id||!p||p.assetId!==target.assetId){if(url.startsWith("blob:")&&!Object.values(urlsRef.current).includes(url))URL.revokeObjectURL(url);return;}
      if(!urlsRef.current[sourceId])changeUrls({...urlsRef.current,[sourceId]:url});
      end();mutate(d=>applyEffectState(d,{...target,slideId},sourceId));toast("효과를 제거하고 원본 사진을 되돌렸습니다.");
    }catch(e){toast(e instanceof Error?e.message:"효과를 제거하지 못했습니다.");}
  }
  function effectsControl(state?:PhotoEffectState){
    const effects=normalizeEffects(state?.steps);return <><div className="fx-inline"><button type="button" className="button secondary full" onClick={()=>void openEffects()}><Sparkles size={15}/> 이미지 편집</button>{state&&<button type="button" className="button secondary fx-clear" title="모든 이미지 효과 제거" aria-label="모든 이미지 효과 제거" onClick={()=>void clearImageEffects()}><RotateCcw size={14}/></button>}</div>{effects.length>0&&<div className="fx-current-label" title={effects.map(e=>presetFor(e.kind).label).join(" → ")}>{effects.map(e=>presetFor(e.kind).label+(e.enabled?"":" (끔)")).join(" · ")}</div>}</>;
  }
  async function openImageEditor(initialTab:ImageEditTab="effects",media?:Media){
    if(!draft||!slide)return;
    const current=draftRef.current;if(!current)return;const slideId=slide.id;
    const selectedImage=selectedLayer&&isImageLayer(selectedLayer)?selectedLayer:undefined;
    const assetId=media?.id??selectedImage?.assetId??(selection?.kind==="photo"?slide.photo.assetId:undefined);
    const metadata=media?media.photoEffects:selectedImage?.photoEffects??(selection?.kind==="photo"?slide.photo.photoEffects:undefined);
    const sourceId=metadata?.sourceAssetId??assetId;
    const selectedMedia=media??draft.media.find(m=>m.id===sourceId)??draft.media.find(m=>m.id===assetId);
    const replace=!media&&assetId&&sourceId?(selectedImage&&!selectedImage.locked&&!selectedImage.hidden?{kind:"layer" as const,id:selectedImage.id,assetId,sourceAssetId:sourceId}:selection?.kind==="photo"?{kind:"photo" as const,id:undefined,assetId,sourceAssetId:sourceId}:undefined):undefined;
    const crop=selectedImage?.crop??legacyCrop;
    const canTrimPair=!!(replace?.kind==="layer"&&selectedImage&&!selectedImage.sourceRegion&&!selectedImage.mask&&!selectedImage.frame&&!selectedImage.flipX&&!selectedImage.flipY&&selectedImage.rotation===0&&crop.zoom===1&&crop.fit==="contain");
    const root=findFrame(slideId)?.querySelector<HTMLElement>(".interactive.slide-canvas"),slot=root?.querySelector<HTMLElement>('[data-element="photo"]');
    const photoGeometry=root&&slot?(()=>{const r=root.getBoundingClientRect(),p=slot.getBoundingClientRect(),k=1080/r.width;return {x:(p.left-r.left)*k,y:(p.top-r.top)*k,width:p.width*k,height:p.height*k};})():undefined;
    try{
      const url=sourceId?await effectSourceUrl(sourceId):undefined;
      if(draftRef.current?.id!==current.id){if(url?.startsWith("blob:")&&!Object.values(urlsRef.current).includes(url))URL.revokeObjectURL(url);return;}
      if(url&&sourceId&&!urlsRef.current[sourceId])changeUrls({...urlsRef.current,[sourceId]:url});
      const source:EffectSource|undefined=url?{url,name:selectedMedia?.name??selectedImage?.name??"사진",steps:normalizeEffects(metadata?.steps)}:undefined;
      end();setCutoutTarget({initialTab,canTrimPair,photoGeometry,draftId:current.id,slideId,slideNumber:index+1,source,replace});
      setEffectTarget(replace&&source&&sourceId?{draftId:current.id,slideId,kind:replace.kind,id:replace.id,assetId:replace.assetId,sourceAssetId:sourceId,source}:null);
    }catch(e){toast(e instanceof Error?e.message:"사진을 열지 못했습니다.");}
  }
  async function smartCropSelected(){
    if(!draft||!slide||!selectedLayer||!isImageLayer(selectedLayer)||!selectedLayer.assetId)return;
    const selected=selectedLayer,slideId=slide.id,draftId=draft.id;
    try{let media=draft.media.find(m=>m.id===selected.assetId);if(!media?.focus){const blob=await db.getBlob(selected.assetId)??await db.getAssetBlob(selected.assetId);if(!blob)throw Error("사진 원본을 찾지 못했습니다.");const {imageDimensions}=await import("./lib/imageDimensions");const size=await imageDimensions(blob);media={id:selected.assetId,name:media?.name??"사진",type:blob.type,...media,...size};}
      if(!media.focus)throw Error("사진에서 중심을 찾지 못했습니다.");if(draftRef.current?.id!==draftId)return;const live=draftRef.current.slides.find(s=>s.id===slideId)?.floating.find(l=>l.id===selected.id);if(!live||!isImageLayer(live)||live.assetId!==selected.assetId)return;
      const {focusCrop}=await import("./lib/smartCrop");const crop=focusCrop(media,live.width,live.height,{...(live.crop??legacyCrop),fit:"cover",zoom:1});
      mutate(d=>cmd.updateFloatingElement({...d,media:d.media.map(m=>m.id===media!.id?{...m,focus:media!.focus}:m)},slideId,selected.id,{crop}));toast("사진 중심에 맞춰 크롭했습니다. 필요하면 직접 조정하세요.");
    }catch(e){toast(e instanceof Error?e.message:"자동 크롭 실패");}
  }
  function restoreOriginal(){
    if(!slide)return;
    if(selectedLayer&&isImageLayer(selectedLayer)&&selectedLayer.originalAssetId){
      mutate(d=>({...d,slides:d.slides.map(s=>s.id!==slide.id?s:{...s,floating:s.floating.map(l=>l.id===selectedLayer.id&&isImageLayer(l)&&l.originalAssetId?{...l,assetId:l.originalAssetId,photoEffects:undefined,originalAssetId:undefined,frame:l.originalFrame??l.frame,mask:l.originalMask??l.mask,originalFrame:undefined,originalMask:undefined}:l)})}));
    }else if(selection?.kind==="photo"&&slide.photo.originalAssetId){
      mutate(d=>cmd.updatePhoto(d,slide.id,{assetId:slide.photo.originalAssetId,photoEffects:undefined,originalAssetId:undefined}));
    }
    toast("원본 사진을 복원했습니다.");
  }
  async function persistEffectPhoto(raw:File,commit?:EffectCommit){
    const {imageDimensions}=await import("./lib/imageDimensions");
    const persist=async(file:File)=>{const media:Media={id:uid(),name:file.name,type:file.type||"image/png",...await imageDimensions(file)};await db.saveBlob(media.id,file);return {media,file};};
    const steps=normalizeEffects(commit?.steps);
    if(activeEffects(steps).length&&!commit?.file)throw Error("효과 이미지 생성에 실패했습니다.");
    const original=await persist(raw),output=commit?.file&&activeEffects(steps).length?await persist(commit.file):original;
    const records=output===original?[original]:[original,output];
    const photoEffects=steps.length?{sourceAssetId:original.media.id,steps}:undefined;
    if(output!==original)output.media={...output.media,photoEffects,focus:original.media.focus};
    return {media:output.media,records,photoEffects};
  }
  async function saveStudioOriginal(steps:EffectStep[],file:File|undefined,source:EffectSource,newSource?:File){
    const target=cutoutTarget,current=draftRef.current;if(!target||!current||current.id!==target.draftId)throw Error("초안이 변경되었습니다.");
    if(!newSource&&effectTarget&&source.url===effectTarget.source.url){await saveImageEffects(steps,file);return;}
    let raw=newSource;
    if(!raw){const response=await fetch(source.url);if(!response.ok)throw Error("원본 사진을 읽지 못했습니다.");const blob=await response.blob();raw=new File([blob],source.name,{type:blob.type});}
    const prepared=await persistEffectPhoto(raw,{steps,file});
    if(draftRef.current?.id!==target.draftId||!draftRef.current.slides.some(s=>s.id===target.slideId))throw Error("원래 슬라이드가 변경되었습니다.");
    const m=prepared.media,ratio=Math.min(1,560/m.width,700/m.height),width=Math.max(20,Math.round(m.width*ratio)),height=Math.max(20,Math.round(m.height*ratio)),id=uid();
    changeUrls({...urlsRef.current,...Object.fromEntries(prepared.records.map(e=>[e.media.id,URL.createObjectURL(e.file)]))});
    end();mutate(d=>cmd.addFloatingElement(cmd.addMedia(d,prepared.records.map(e=>e.media)),target.slideId,{id,kind:"image",assetId:m.id,photoEffects:prepared.photoEffects,name:source.name,x:Math.round((1080-width)/2),y:Math.round((d.height-height)/2),width,height,rotation:0,opacity:1,lockAspect:true,crop:{x:50,y:50,zoom:1,fit:"contain"}}));
    closeImageEditor();selectFrameElement(target.slideId,{kind:"layer",id});setMobilePane("properties");toast("이미지를 새 레이어로 추가했습니다.");
  }
  async function addCutout(file:File,mode:"replace"|"new"="new",commit?:EffectCommit) {
    const target=cutoutTarget;
    if(!target)throw Error("누끼 작업 화면을 다시 열어 주세요.");
    const current=draftRef.current;
    if(!current||current.id!==target.draftId||!current.slides.some(s=>s.id===target.slideId))throw Error("원래 슬라이드가 변경되었습니다.");
    const prepared=await persistEffectPhoto(file,commit),media=prepared.media,photoEffects=prepared.photoEffects,records=prepared.records;
    if(draftRef.current?.id!==target.draftId||!draftRef.current.slides.some(s=>s.id===target.slideId))throw Error("원래 슬라이드가 변경되었습니다.");
    const layerId=uid(),ratio=Math.min(560/media.width,700/media.height,1),w=Math.max(20,Math.round(media.width*ratio)),h=Math.max(20,Math.round(media.height*ratio));
    changeUrls({...urlsRef.current,...Object.fromEntries(records.map(e=>[e.media.id,URL.createObjectURL(e.file)]))});
    end();
    const replace=mode==="replace"?target.replace:undefined;
    if(replace){
      const page=draftRef.current.slides.find(s=>s.id===target.slideId)!;
      const original=replace.kind==="layer"?page.floating.find(l=>l.id===replace.id&&isImageLayer(l)):page.photo;
      if(!original||!("assetId" in original)||original.assetId!==replace.assetId)throw Error("원본 사진이 변경되었습니다.");
      mutate(d=>{const withMedia=cmd.addMedia(d,records.map(e=>e.media));return {...withMedia,slides:withMedia.slides.map(s=>s.id!==target.slideId?s:replace.kind==="photo"?{...s,photo:{...s.photo,assetId:media.id,photoEffects,originalAssetId:s.photo.originalAssetId??replace.sourceAssetId??replace.assetId}}:{...s,floating:s.floating.map(l=>isImageLayer(l)&&l.id===replace.id?{...l,assetId:media.id,photoEffects,originalAssetId:l.originalAssetId??replace.sourceAssetId??replace.assetId,originalFrame:l.originalAssetId?l.originalFrame:l.frame,originalMask:l.originalAssetId?l.originalMask:l.mask,frame:l.frame?{...l.frame,cutout:true}:undefined,mask:undefined}:l)})};});
      closeImageEditor();selectFrameElement(target.slideId,replace.kind==="layer"?{kind:"layer",id:replace.id!}:{kind:"photo"});toast("원본을 보존하고 누끼를 적용했습니다.");return;
    }
    mutate(d=>cmd.addFloatingElement(cmd.addMedia(d,records.map(e=>e.media)),target.slideId,{
      kind:"image",id:layerId,assetId:media.id,photoEffects,name:"누끼 · "+file.name.replace(/\.png$/i,""),
      x:Math.round((1080-w)/2),y:Math.round((d.height-h)/2),width:w,height:h,rotation:0,opacity:1,lockAspect:true,crop:{x:50,y:50,zoom:1,fit:"contain"}
    }));
    closeImageEditor();selectFrameElement(target.slideId,{kind:"layer",id:layerId});setMobilePane("properties");toast("누끼 이미지를 새 레이어로 추가했습니다.");
  }
  async function addCutoutPair(pair:CutoutPair,foregroundCommit?:EffectCommit,backgroundCommit?:EffectCommit){
    const target=cutoutTarget;if(!target)throw Error("누끼 작업 화면을 다시 열어 주세요.");
    const current=draftRef.current,slideId=target.slideId;
    if(!current||current.id!==target.draftId||!current.slides.some(s=>s.id===slideId))throw Error("원래 슬라이드가 변경되었습니다.");
    const replace=pair.replace?target.replace:undefined;
    const [bg,fg,original]=await Promise.all([persistEffectPhoto(pair.background,backgroundCommit),persistEffectPhoto(pair.foreground,foregroundCommit),...(replace?[]:[persistEffectPhoto(pair.original)])]);
    const entries=[...bg.records,...fg.records,...(original?.records??[])],live=draftRef.current,sourcePage=live?.slides.find(s=>s.id===slideId);
    if(!sourcePage||live?.id!==current.id)throw Error("원래 슬라이드가 변경되었습니다.");
    const sourceLayer=replace?.kind==="layer"?sourcePage.floating.find((l):l is ImageLayer=>isImageLayer(l)&&l.id===replace.id):undefined;
    if(replace&&(replace.kind==="layer"?sourceLayer?.assetId:sourcePage.photo.assetId)!==replace.assetId)throw Error("원본 사진이 변경되었습니다.");
    if(replace?.kind==="photo"&&!target.photoGeometry)throw Error("사진 위치를 찾지 못했습니다. 새 레이어 추가를 선택하세요.");
    const foregroundId=uid(),backgroundId=sourceLayer?.id??uid(),name=pair.background.name.replace(/-복원배경\.png$/,"");
    const {chosenFocus}=await import("./lib/smartCrop");const focus=chosenFocus(pair.subjectBounds,bg.media.width,bg.media.height);
    const mediaW=bg.media.width,mediaH=bg.media.height,ratio=Math.min(1,760/mediaW,Math.min(current.height*.72,900)/mediaH);
    const bw=mediaW*ratio,bh=mediaH*ratio;
    const base:ImageLayer=sourceLayer??(replace?.kind==="photo"?{id:backgroundId,kind:"image",assetId:bg.media.id,...target.photoGeometry!,rotation:0,opacity:1,flipX:sourcePage.photo.flipX,flipY:sourcePage.photo.flipY,crop:{fit:"cover",x:sourcePage.photo.x,y:sourcePage.photo.y,zoom:sourcePage.photo.zoom}}:{id:backgroundId,kind:"image",assetId:bg.media.id,x:(1080-bw)/2,y:(current.height-bh)/2,width:bw,height:bh,rotation:0,opacity:1,lockAspect:true,crop:{fit:"contain",x:50,y:50,zoom:1}});
    const background:ImageLayer={...base,photoEffects:bg.photoEffects,assetId:bg.media.id,name:"복원 배경 · "+name,originalAssetId:base.originalAssetId??replace?.sourceAssetId??replace?.assetId??original?.media.id};
    const foreground:ImageLayer={...base,photoEffects:fg.photoEffects,id:foregroundId,assetId:fg.media.id,name:"인물 · "+name,groupId:undefined,groupName:undefined,opinionRole:undefined,locked:false,hidden:false,originalAssetId:undefined,originalFrame:undefined,originalMask:undefined,lockAspect:true,
      frame:base.frame&&!base.frame.cutout?{...base.frame,background:"transparent",borderColor:"transparent"}:undefined};
    // Trim regular contained images to a tight subject box. For cropped/rotated
    // frames we keep the full transparent plane to preserve exact alignment.
    if(!replace||target.canTrimPair){
      const crop=base.crop??legacyCrop,k=Math.min(base.width/mediaW,base.height/mediaH);
      foreground.x=base.x+(base.width-mediaW*k)*crop.x/100+pair.bounds.x*k;
      foreground.y=base.y+(base.height-mediaH*k)*crop.y/100+pair.bounds.y*k;
      foreground.width=pair.bounds.width*k;foreground.height=pair.bounds.height*k;
      foreground.crop={fit:"contain",x:50,y:50,zoom:1};
    }
    changeUrls({...urlsRef.current,...Object.fromEntries(entries.map(e=>[e.media.id,URL.createObjectURL(e.file)]))});
    end();mutate(d=>{const next=cmd.addMedia(d,entries.map(e=>e.media));const sourceId=replace?.sourceAssetId??replace?.assetId??original?.media.id;return {...next,media:next.media.map(m=>m.id===sourceId?{...m,focus}:m),slides:next.slides.map(s=>s.id!==slideId?s:sourceLayer?{...s,floating:s.floating.flatMap(l=>l.id===sourceLayer.id?[background,foreground]:[l])}:replace?.kind==="photo"?{...s,photo:{...s.photo,assetId:bg.media.id,photoEffects:bg.photoEffects,originalAssetId:s.photo.originalAssetId??replace.sourceAssetId??replace.assetId},floating:[foreground,...s.floating]}:{...s,floating:[...s.floating,background,foreground]})};});
    closeImageEditor();selectFrameElement(slideId,{kind:"layer",id:foregroundId});setMobilePane("properties");toast("인물과 복원 배경을 분리했습니다. 각각 이동하고 편집할 수 있습니다.");
  }
  function moveLayerTo(id:string,position:number) {
    if(slide)mutate(d=>cmd.moveFloatingElementTo(d,slide.id,id,position));
  }
  function layerOrderControls(l:FloatingElement) {
    const i=layers.findIndex(x=>x.id===l.id),disabled=!!(l.hidden||l.locked);
    return <div className="inspector-layer-order" aria-label="레이어 순서">
      <IconButton title="맨 앞으로" disabled={disabled||i===layers.length-1} onClick={()=>moveLayerTo(l.id,layers.length-1)}><ChevronsUp size={17}/></IconButton>
      <IconButton title="한 단계 앞으로" disabled={disabled||i===layers.length-1} onClick={()=>moveLayerTo(l.id,i+1)}><ArrowUp size={17}/></IconButton>
      <IconButton title="한 단계 뒤로" disabled={disabled||i===0} onClick={()=>moveLayerTo(l.id,i-1)}><ArrowDown size={17}/></IconButton>
      <IconButton title="맨 뒤로" disabled={disabled||i===0} onClick={()=>moveLayerTo(l.id,0)}><ChevronsDown size={17}/></IconButton>
    </div>;
  }
  function duplicateSelectedLayer() {
    if (!slide || !selectedLayer) return;
    const id = uid();
    end();
    mutate(d => cmd.duplicateLayer(d, slide.id, selectedLayer.id, id));
    selectElement({ kind: "layer", id });
  }
  function copySelectedLayer(event?: ClipboardEvent) {
    if (!draft || !selectedLayer) return;
    const token = "Carousel Studio layer " + uid();
    const media = isImageLayer(selectedLayer) ? draft.media.find(m => m.id === selectedLayer.assetId) : undefined;
    copiedLayer.current = { layer: structuredClone(selectedLayer), media, token };
    setHasCopiedLayer(true);
    if (event) {
      event.preventDefault();
      event.clipboardData?.setData("text/plain", token);
    } else {
      void navigator.clipboard?.writeText(token).catch(() => {});
    }
    toast("레이어를 복사했습니다.");
  }
  async function pasteCopiedLayer() {
    const copied = copiedLayer.current, target = slide?.id, current = draftRef.current;
    if (!copied || !target || !current) return;
    try {
      if (isImageLayer(copied.layer)) for(const id of [copied.layer.assetId,copied.layer.photoEffects?.sourceAssetId].filter((id):id is string=>!!id&&!urlsRef.current[id])) {
        const path=presetPhotoPath(id);const blob = path?undefined:await db.getBlob(id) ?? await db.getAssetBlob(id);
        if (!blob&&!path) throw Error("원본 이미지 없음");
        if (draftRef.current?.id !== current.id) return;
        changeUrls({ ...urlsRef.current, [id]: path?import.meta.env.BASE_URL+path:URL.createObjectURL(blob!) });
      }
      if (draftRef.current?.id !== current.id || !draftRef.current.slides.some(s => s.id === target)) return;
      const id = uid();
      end(); mutate(d => cmd.pasteLayer(d, target, copied.layer, id, copied.media));
      selectElement({ kind: "layer", id });
      toast("레이어를 붙여넣었습니다.");
    } catch { toast("레이어를 붙여넣지 못했습니다."); }
  }
  useEffect(() => {
    const copy = (e: ClipboardEvent) => {
      if (modal || cutoutTarget || effectTarget || busy || isEditing(e.target) || window.getSelection()?.toString()) return;
      if (selectedLayer) copySelectedLayer(e);
    };
    const paste = (e: ClipboardEvent) => {
      if (modal || cutoutTarget || effectTarget || busy || !slide || isEditing(e.target)) return;
      const files = clipboardImages(e.clipboardData);
      if (files.length) {
        e.preventDefault(); e.stopPropagation();
        (document.activeElement as HTMLElement)?.blur();
        void importCanvasImages(files,slide.id);
        return;
      }
      const imageUrl=clipboardImageUrl(e.clipboardData);
      if(imageUrl){e.preventDefault();e.stopPropagation();const target=slide.id;void readImageUrl(imageUrl).then(file=>importCanvasImages([file],target)).catch(()=>toast("웹 이미지에 접근할 수 없습니다. 이미지 복사 또는 파일 다운로드 후 다시 넣어 주세요."));return;}
      if (copiedLayer.current && e.clipboardData?.getData("text/plain") === copiedLayer.current.token) {
        e.preventDefault(); e.stopPropagation(); void pasteCopiedLayer();
      }
    };
    window.addEventListener("copy", copy);
    window.addEventListener("paste", paste, true);
    return () => { window.removeEventListener("copy", copy); window.removeEventListener("paste", paste, true); };
  }, [draft, slide?.id, selectedLayer, modal, busy, cutoutTarget, effectTarget]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (
        target.isContentEditable ||
        target.closest(
          "input,textarea,select,[contenteditable=true],[contenteditable=plaintext-only]",
        ) ||
        modal ||
        cutoutTarget ||
        effectTarget ||
        busy
      )
        return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (
        ctrl &&
        (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y")
      ) {
        e.preventDefault();
        historyMove(e.key.toLowerCase() === "z" && !e.shiftKey);
        return;
      }
      if (!slide || !selection) return;
      if(selection.kind==="layer"&&multiLayers.length>1){
        if(e.key==="Delete"||e.key==="Backspace"){e.preventDefault();removeBulk();return;}
        const dir:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
        if(dir[e.key]){e.preventDefault();const n=e.shiftKey?10:1;moveBulk(dir[e.key][0]*n,dir[e.key][1]*n);return;}
        if(ctrl&&e.key.toLowerCase()==="d"){e.preventDefault();return;}
      }
      if (ctrl && e.key.toLowerCase() === "d" && selectedLayer) { e.preventDefault(); duplicateSelectedLayer(); return; }
      if (selectedLayer?.locked || selectedLayer?.hidden) return;
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selection.kind === "layer"
      ) {
        e.preventDefault();
        mutate((d) =>
          selectedLayer?.kind === "shape"
            ? cmd.removeShape(d, slide.id, selection.id)
            : cmd.removeFloatingElement(d, slide.id, selection.id),
        );
        setSelection(null);
        setRichSelection(null);
        return;
      }
      const directions: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const dir = directions[e.key];
      if (!dir) return;
      e.preventDefault();
      const n = e.shiftKey ? 10 : 1;
      if (selection.kind === "field") {
        const p = slide.offsets[selection.id];
        mutate((d) =>
          cmd.setElementOffset(d, slide.id, selection.id, {
            x: p.x + dir[0] * n,
            y: p.y + dir[1] * n,
          }),
        );
      }
      if (selection.kind === "layer" && selectedLayer)
        layerChange(selectedLayer.id, {
          x: selectedLayer.x + dir[0] * n,
          y: selectedLayer.y + dir[1] * n,
        });
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [draft, slide, selection, modal, busy, selectedLayer, cutoutTarget, effectTarget, multiIds]);
  async function showDrafts() {
    try {
      if (draftRef.current) await saveNow(draftRef.current);
      setDraftList(
        (await db.listDrafts()).sort((a, b) => b.updatedAt - a.updatedAt),
      );
      setModal("drafts");
    } catch (e) {
      toast("초안 목록을 불러올 수 없습니다.");
    }
  }
  function openTemplateGallery(source:"all"|TemplateRef["source"]="all",resume=false,mode?:ApplyMode) {
    const ref=resume?defaultThemeRef(draftRef.current??undefined):undefined;
    setTemplateStartTab(ref?.source??source);
    setTemplateStartRef(ref);
    setTemplateStartMode(mode??(resume?"insert":"new"));
    setModal("templates");
  }
  async function applyGalleryPages(theme:GalleryTheme,indices:number[],mode:ApplyMode) {
    setBusy("선택한 페이지 적용 중…");
    try {
      const current=draftRef.current, after=slide?.id;
      let next:Draft;
      if(theme.ref.source==="built-in"){
        const native=makePresetDraft(theme.ref.id as PresetId,mode==="new"?1350:current?.height??1350);
        const selected=[...new Set(indices)].sort((a,b)=>a-b);
        if(!selected.length||selected.some(i=>!native.slides[i]))throw Error("페이지 선택 오류");
        next={...native,slides:selected.map(i=>native.slides[i])};
      }else{
        if(!theme.info)throw Error("템플릿 정보를 찾을 수 없습니다.");
        next=await loadPenpotTemplate(theme.info,indices);
      }
      if(mode==="new"||!current){
        await switchDraft(cmd.createTemplateDraft(next,theme.ref,theme.name));
      }else{
        // Load only images used by the selected pages. Reuse the existing draft URLs.
        const incoming=await db.loadUrls(next);
        if(draftRef.current!==current){
          Object.values(incoming).filter(Boolean).forEach(URL.revokeObjectURL);
          throw Error("초안이 변경되었습니다. 다시 시도해 주세요.");
        }
        const merged={...urlsRef.current};
        for(const [id,url] of Object.entries(incoming)){
          if(merged[id]&&url)URL.revokeObjectURL(url);
          else if(url)merged[id]=url;
        }
        changeUrls(merged);
        const oldIndex=current.slides.findIndex(s=>s.id===after);
        const pos=oldIndex<0?current.slides.length:mode==="replace"?oldIndex:oldIndex+1;
        end();
        mutate(d=>cmd.applyTemplatePages(d,next,theme.ref,after,mode==="replace"));
        const target=draftRef.current?.slides[pos];
        if(target)selectSlide(target.id);
        setMobilePane("canvas");setModal(null);
      }
      toast(next.slides.length+"장 템플릿 페이지 "+(mode==="new"?"열기":mode==="replace"?"교체":"추가")+" 완료");
    }catch(e){console.error(e);toast("템플릿 페이지를 적용하지 못했습니다.");throw e;}
    finally{setBusy("");}
  }
  async function switchDraft(d: Draft) {
    try {
      clearTimeout(saveTimer.current);
      if (draftRef.current && draftRef.current.id !== d.id)
        await saveNow(draftRef.current);
      await db.saveDraft(d);
      await openDraft(d);
      setModal(null);
    } catch {
      toast("초안을 열 수 없습니다.");
    }
  }
  async function manageDraft(
    action: "rename" | "duplicate" | "delete",
    d: Draft,
  ) {
    try {
      if (action === "rename") {
        const name = prompt("초안 이름", d.name);
        if (name === null) return;
        const next = cmd.stamp(cmd.renameDraft(d, name));
        await db.saveDraft(next);
        if (d.id === draftRef.current?.id) install(next);
      } else if (action === "duplicate") {
        await db.saveDraft(cmd.duplicateDraft(d));
      } else {
        if (!confirm("이 초안을 삭제할까요?")) return;
        clearTimeout(saveTimer.current);
        await db.deleteDraft(d.id);
        if (d.id === draftRef.current?.id) {
          const remaining = (await db.listDrafts()).sort(
            (a, b) => b.updatedAt - a.updatedAt,
          );
          const next = remaining[0] ?? newDraft();
          await db.saveDraft(next);
          await openDraft(next);
        }
      }
      setDraftList(
        (await db.listDrafts()).sort((a, b) => b.updatedAt - a.updatedAt),
      );
    } catch {
      toast("초안 작업에 실패했습니다.");
    }
  }
  async function runExport(all:boolean,forcePreview=false) {
    if(!draft||!slide||exportAbort.current||busy)return;
    const range=parseExportRange(exportRange,draft.slides.length);
    if(all&&range.error){toast(range.error);return;}
    const indices=all?range.indices:[index],count=indices.length;
    if(!count)return;
    const abort=new AbortController();exportAbort.current=abort;
    setModal(null);setExportFile(null);setBusy(all?"ZIP 생성 중":"PNG 생성 중");
    setExportProgress({done:0,total:count,current:indices[0]+1});
    try{
      const {captureSlide,download,makeExportZip}=await import("./lib/export");
      const result=all
        ?await makeExportZip(draft,urls,exportScale,p=>setExportProgress(old=>({...p,cancelling:old?.cancelling})),indices,abort.signal)
        :{blob:await captureSlide(slide,draft.height,urls,exportScale,abort.signal),name:fileName(index)};
      if(abort.signal.aborted)return;
      setExportProgress({done:count,total:count});
      if(forcePreview||previewBeforeSave||isAppleTouch()||matchMedia("(max-width: 950px) and (pointer: coarse)").matches)
        setExportFile({...result,url:URL.createObjectURL(result.blob),count,width:1080*exportScale,height:draft.height*exportScale});
      else{download(result.blob,result.name);toast(count+"장 내보내기가 완료되었습니다.");}
    }catch(e){
      if(!abort.signal.aborted){console.error(e);toast("내보내기 실패: "+(e instanceof Error?e.message:"다시 시도해 주세요."));setModal("export");}
    }finally{exportAbort.current=null;setExportProgress(null);setBusy("");if(abort.signal.aborted)toast("내보내기를 취소했습니다. 편집 작업은 그대로 유지됩니다.");}
  }
  function cancelExport(){const abort=exportAbort.current;if(!abort)return;abort.abort();setExportProgress(p=>p?{...p,cancelling:true}:p);}
  function shareExport() {
    if (!exportFile) return;
    const file = new File([exportFile.blob], exportFile.name, { type: exportFile.blob.type || (exportFile.name.endsWith(".zip") ? "application/zip" : "image/png") });
    if (!navigator.canShare?.({ files: [file] })) {
      toast("이 기기에서는 파일 공유를 지원하지 않습니다. 다운로드를 이용하세요.");
      return;
    }
    // Call immediately within the Save/Share button's activation.
    void navigator.share({ files: [file] }).catch(e => {
      if (e?.name !== "AbortError") toast("공유 실패. 다운로드를 이용하세요.");
    });
  }
  const parsed = modal === "script" ? parseScript(script) : [];
  function prepareAiPlan(raw:unknown,requireTarget=false) {
    const base=draftRef.current;
    if(!base)throw Error("열린 초안이 없습니다.");
    return {base,plan:buildPlan(raw,base,catalogRef.current,revisionRef.current,requireTarget)};
  }
  function summarizeAi({base,plan}:{base:Draft;plan:PlanPreview}):PreviewInfo {
    const old=new Map(base.slides.map(s=>[s.id,JSON.stringify(s)]));
    const added=plan.next.slides.filter(s=>!old.has(s.id)).length,removed=base.slides.filter(s=>!plan.next.slides.some(n=>n.id===s.id)).length;
    const changed=plan.next.slides.filter(s=>old.has(s.id)&&(base.height!==plan.next.height||old.get(s.id)!==JSON.stringify(s))).length;
    return {commands:plan.summaries,before:base.slides.length,after:plan.next.slides.length,changed,added,removed};
  }
  async function commitAiPlan(prepared:{base:Draft;plan:PlanPreview}, guard=()=>true) {
    const {base,plan}=prepared;
    if(draftRef.current!==base)throw Error("검증 후 초안이 변경되었습니다. 다시 검증하세요.");
    if(!guard())throw Error("MCP 편집 권한이 해제되었습니다.");
    if(busy||cutoutTarget||effectTarget||(importing.current&&plan.assetIds.length))throw Error("다른 작업이 진행 중입니다. 완료 후 다시 시도하세요.");
    const loaded:Record<string,string>={};
    try{
      for(const id of plan.assetIds){
        if(urlsRef.current[id])continue;
        const blob=await db.getBlob(id)??await db.getAssetBlob(id);
        if(!blob)throw Error("등록 이미지 원본이 없습니다: "+id);
        loaded[id]=URL.createObjectURL(blob);
      }
      if(draftRef.current!==base)throw Error("초안이 변경되었습니다. 다시 검증하세요.");
      if(!guard())throw Error("MCP 편집 권한이 해제되었습니다.");
      if(Object.keys(loaded).length)changeUrls({...urlsRef.current,...loaded});
      end();mutate(()=>plan.next);
      if(draftRef.current!==base)selectSlide(plan.affectedSlideId);
      toast("AI 편집 명령 "+plan.summaries.length+"개 적용 완료");
    }catch(e){Object.values(loaded).forEach(url=>URL.revokeObjectURL(url));throw e;}
  }
  async function handleMcpJob(job:BridgeJob,canWrite:()=>boolean,canShareImage:()=>boolean) {
    const base=draftRef.current;
    if(!base)throw Error("열린 초안이 없습니다.");
    if(job.action==="state")return {ok:true,...editorState(base,revisionRef.current,catalogRef.current,selectedId)};
    if(job.action==="assets"){
      if(typeof job.args.query!=="string")throw Error("검색어는 문자열이어야 합니다.");
      return {ok:true,assets:searchAssets(catalogRef.current,job.args.query,base.media)};
    }
    if(job.action==="preview"){
      const p=prepareAiPlan(job.args.plan,true);
      return {ok:true,preview:summarizeAi(p),draftId:base.id,revision:revisionRef.current};
    }
    if(job.action==="review"){
      const p=job.args.plan===undefined?null:prepareAiPlan(job.args.plan,true);
      const target=p?.plan.next??base,index=job.args.slide;
      if(typeof index!=="number"||!Number.isInteger(index)||index<1||index>target.slides.length)throw Error("슬라이드 번호를 확인하세요.");
      const loaded:Record<string,string>={};
      const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),Math.max(0,job.deadline-Date.now()-1000));
      try{
        for(const id of p?.plan.assetIds??[]){if(urlsRef.current[id])continue;const blob=await db.getBlob(id)??await db.getAssetBlob(id);if(blob)loaded[id]=URL.createObjectURL(blob);}
        const {reviewDraft}=await import("./lib/aiReview");
        const [{image,...review}]=await reviewDraft(target,{...urlsRef.current,...loaded},[target.slides[index-1].id],controller.signal);
        let png:string|undefined;
        if(image&&canShareImage()){
          const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=reject;reader.readAsDataURL(image);});
          if(canShareImage())png=data;
        }
        return {ok:true,review,draftId:base.id,revision:revisionRef.current,...(png?{png}:{imageShared:false})};
      }finally{clearTimeout(timer);Object.values(loaded).forEach(u=>URL.revokeObjectURL(u));}
    }
    if(job.action==="apply"){
      if(!canWrite())throw Error("편집기 AI 명령 > MCP 연결에서 자동 적용을 허용하거나 JSON 명령을 직접 검증 후 적용하세요.");
      if(isEditing(document.activeElement)||transaction.current)throw Error("텍스트 또는 속성 편집 중입니다. 편집을 마친 뒤 다시 시도하세요.");
      const p=prepareAiPlan(job.args.plan,true);
      await commitAiPlan(p,canWrite);
      return {ok:true,applied:p.plan.summaries,draftId:base.id,revision:revisionRef.current,slideCount:draftRef.current!.slides.length};
    }
    throw Error("지원하지 않는 MCP 도구입니다.");
  }
  const mcpBridge=useMcpBridge(handleMcpJob);
  useEffect(()=>{setCropLayer(old=>old&&(old.slideId!==activeSlideId||selection?.kind!=="layer"||selection.id!==old.id)?null:old);},[activeSlideId,selection]);
  useEffect(()=>{const esc=(e:KeyboardEvent)=>{if(e.key==="Escape")setCropLayer(null);};window.addEventListener("keydown",esc);return()=>window.removeEventListener("keydown",esc);},[]);
  const closeModal = useCallback(() => setModal(null), []);
  if (!draft || !slide)
    return (
      <div className="loading-screen">
        <LoaderCircle className="spin" />{" "}
        {storageBlocked
          ? "기존 편집기 탭을 닫으면 초안 마이그레이션이 계속됩니다."
          : "작업실을 준비하는 중..."}
      </div>
    );
  const fieldElement=selection?.kind==="field"?findFrame(slide.id)?.querySelector<HTMLElement>(`.interactive.slide-canvas .flow-field[data-element="${selection.id}"]`):undefined;
  const rang = (
    label: string,
    key: keyof SlideStyle,
    min: number,
    max: number,
    step = 1,
    unit = "px",
  ) => (
    <Range
      label={label}
      value={slide.style[key] as number}
      min={min}
      max={max}
      step={step}
      unit={unit}
      onChange={(v) => styleChange({ [key]: v })}
      begin={begin}
      end={end}
    />
  );
  const layerPanel=(              <section className="left-layers" aria-label="레이어 패널">
              <div className="navigator-section-head">
                <h2>레이어</h2>
                <div className="nav-head-actions">
                  <IconButton title="텍스트 레이어 추가" onClick={addFreeText}><Type size={16}/></IconButton>
                  <IconButton title="사진 프레임 추가" onClick={addPhotoFrame}><ImageIcon size={16}/></IconButton>
                  <IconButton title="이미지 레이어 추가 · 파일에서 바로 삽입" onClick={()=>directImageInput.current?.click()}><FileImage size={16}/></IconButton>
                </div>
              </div>
              <input className="layer-search" aria-label="레이어 검색" placeholder="레이어 검색" value={layerSearch} onChange={e=>setLayerSearch(e.target.value)}/>
              <div className="layer-scroll">
                                  {layers.length === 0 ? (
                    slide.layout==="freeform"?<p className="empty-note">아직 레이어가 없습니다.</p>:null
                  ) : (
                    <>
                    <div className="layer-stack-label"><span>맨 앞</span></div>
                    <div className="layer-list">
                      {layerBlocks(layers).map(block=>{
 const items=block.members.filter(l=>!layerSearch||layerLabel(l,draft).toLowerCase().includes(layerSearch.toLowerCase())||block.name?.includes(layerSearch));
 if(!items.length)return null;
 const closed=!!block.name&&(collapsedGroups[block.key]??true)&&!layerSearch&&!items.some(l=>selectedLayer?.id===l.id);
 return <div className={block.name?"layer-group":"layer-single"} key={block.key}>
 {block.name&&<div className="layer-group-head"><button aria-label={block.name+" 펼치기"} aria-expanded={!closed} onClick={()=>setCollapsedGroups(old=>({...old,[block.key]:!closed}))}><ChevronRight className={closed?"":"expanded-chevron"} size={13}/><Layers size={13}/><span>{block.name}</span><small>{items.length}</small></button><IconButton title="그룹 전체 선택" onClick={()=>{const ids=items.map(l=>l.id);selectFrameElement(slide.id,{kind:"layer",id:ids[0]});multiRef.current=ids;setMultiIds(ids);}}><Square size={13}/></IconButton>{block.manual&&<IconButton title="그룹 해제" onClick={()=>mutate(d=>ungroupLayers(d,slide.id,block.members.map(l=>l.id)))}><Unlink2 size={13}/></IconButton>}</div>}
 {!closed&&items.map((l) => (
                        <div key={l.id} className={"layer-row-wrap" + (selectedLayer?.id === l.id ? " current" : multiIds.includes(l.id)?" multi-picked":"") + (l.hidden ? " is-hidden" : "") +(layerDragOver===l.id?" layer-drag-over":"")}
                          onDragOver={e=>{if(draggedLayer.current&&draggedLayer.current!==l.id){e.preventDefault();e.dataTransfer.dropEffect="move";setLayerDragOver(l.id);}}}
                          onDragLeave={()=>setLayerDragOver(prev=>prev===l.id?null:prev)}
                          onDrop={e=>{if(draggedLayer.current){e.preventDefault();moveLayerTo(draggedLayer.current,layers.findIndex(x=>x.id===l.id));draggedLayer.current=null;setLayerDragOver(null);}}}>
                          <span className={"layer-drag-handle"+(l.locked||l.hidden?" disabled":"")} title="드래그하여 레이어 순서 변경" draggable={!l.locked&&!l.hidden}
                            onDragStart={e=>{draggedLayer.current=l.id;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",l.id);}}
                            onDragEnd={()=>{draggedLayer.current=null;setLayerDragOver(null);}}><GripVertical size={16}/></span>
                          <button className="layer-row" title={layerLabel(l, draft)} onClick={e=>pickFrameLayer(slide.id,l.id,e.shiftKey)} onDoubleClick={()=>{setRenamingLayer(l.id);setRenameText(layerLabel(l,draft));}} aria-pressed={multiIds.includes(l.id)||selectedLayer?.id===l.id}>
                            {l.kind === "shape" ? <span className="shape-mini"><Shapes size={18}/></span> :
                              l.kind === "text" ? <span className="shape-mini"><Type size={18}/></span> :
                              urls[l.assetId] ? <img src={urls[l.assetId]} alt=""/> : <span className="shape-mini"><ImageIcon size={18}/></span>}
                            <span>{layerLabel(l, draft)}</span>
                          </button>
                          {renamingLayer===l.id&&<input autoFocus className="layer-rename" aria-label="레이어 이름" value={renameText} onChange={e=>setRenameText(e.target.value)} onBlur={()=>{mutate(d=>renameLayer(d,slide.id,l.id,renameText));setRenamingLayer(null);}} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();if(e.key==="Escape"){e.preventDefault();setRenamingLayer(null);}}}/>}
                          <IconButton title={(l.hidden ? "레이어 표시: " : "레이어 숨기기: ") + layerLabel(l, draft)} active={!!l.hidden}
                            onClick={() => mutate(d => cmd.setLayerFlags(d, slide.id, l.id, {hidden:!l.hidden}))}>
                            {l.hidden ? <EyeOff size={15}/> : <Eye size={15}/>}
                          </IconButton>
                          <IconButton title={(l.locked ? "레이어 잠금 해제: " : "레이어 잠금: ") + layerLabel(l, draft)} active={!!l.locked}
                            onClick={() => mutate(d => cmd.setLayerFlags(d, slide.id, l.id, {locked:!l.locked}))}>
                            {l.locked ? <Lock size={15}/> : <Unlock size={15}/>}
                          </IconButton>
                        </div>
                      ))}</div>})}
                    </div>
                    
                    </>
                  )}
{slide.layout!=="freeform"&&<div className="base-layer-stack">
                    <div className="layer-stack-label"><span>기본 요소</span></div>
                    {(["subtitle","title","body","keyword"] as const).map(field=><button key={field} className={"base-layer-row"+(selection?.kind==="field"&&selection.id===field?" current":"")} aria-pressed={selection?.kind==="field"&&selection.id===field} onClick={()=>selectElement({kind:"field",id:field})}><Type size={15}/><span>{fieldNames[field]}</span></button>)}
                    {["split-top","split-bottom","split-left","split-right","full-bg"].includes(slide.layout)&&<button className={"base-layer-row"+(selection?.kind==="photo"?" current":"")} aria-pressed={selection?.kind==="photo"} onClick={()=>selectElement({kind:"photo"})}><ImageIcon size={15}/><span>{slide.photo.originalAssetId?"사진 슬롯 · 복원/누끼":"사진 슬롯"}</span></button>}
                  </div>}
              </div>
              <div className="layer-panel-footer">
                <div className="layer-panel-actions">
                  <IconButton title="레이어 복사" disabled={!selectedLayer} onClick={()=>copySelectedLayer()}><Copy size={16}/></IconButton>
                  <IconButton title="레이어 붙여넣기" disabled={!hasCopiedLayer} onClick={()=>void pasteCopiedLayer()}><Clipboard size={16}/></IconButton>
                  <IconButton title="미디어에서 추가" onClick={()=>openLeft("media")}><ImageIcon size={16}/></IconButton>
                  <IconButton title="이미지 편집 열기" onClick={()=>void openEffects()}><Sparkles size={16}/></IconButton>
                  <IconButton title="선택 레이어 편집" disabled={!selection} onClick={()=>{setRightTab("edit");setMobilePane("properties");}}><PanelRight size={16}/></IconButton>
                </div>
                {selectedLayer&&multiLayers.length<2&&<div className="mobile-layer-order">{layerOrderControls(selectedLayer)}</div>}
              </div>
            </section>);
  const docColors=[...new Set(draft.slides.flatMap(s=>[s.style.background,s.style.color,s.style.accent,...Object.values(s.fieldStyles??{}).map(f=>f?.color),...s.floating.flatMap(l=>l.kind==="text"?[l.textStyle.color,...(l.marks??[]).map(m=>m.color)]:l.kind==="shape"?[l.shape.fill,l.shape.stroke]:[])]).filter((c):c is string=>typeof c==="string"&&/^#[0-9a-f]{3,8}$/i.test(c)))].slice(0,28);
  return (<DocumentColors.Provider value={docColors}>
    <div className="app-shell studio-workspace">
      <header className="topbar" inert={!!(modal||cutoutTarget||effectTarget)}>
        <div className="brand">
          <div className="brand-logo">
            <Layers size={22} strokeWidth={2.3} />
          </div>
          <div>
            <strong>
              Carousel<span> Studio</span>
            </strong>
            <small>Carousel workspace</small>
          </div>
        </div>
        <div className="header-sep" />
        <button className="draft-title" onClick={showDrafts}>
          <FolderOpen size={17} />
          <span>{draft.name}</span>
          <ChevronDown size={14} />
        </button>
        <span className={"save-status " + status}>
          {status === "saved" ? (
            <CheckCircle2 size={14} />
          ) : status === "error" ? (
            <CloudOff size={14} />
          ) : (
            <span className="status-dot" />
          )}
          {
            {
              saved: "저장 완료",
              dirty: "저장 대기",
              saving: "저장 중",
              loading: "불러오는 중",
              error: "저장 실패",
            }[status]
          }
        </span>
        <div className="top-spacer" />
        <div className="header-actions">
        <IconButton title={privateCloudReady?"개인 에셋 등록 완료":"개인 에셋 동기화 설정"} onClick={()=>setModal("cloud")} active={privateCloudReady}><CloudDownload size={19}/></IconButton>
        <div className="history-tools">
          <IconButton
            title="실행 취소 (Ctrl+Z)"
            disabled={!history.undo}
            onClick={() => historyMove(true)}
          >
            <Undo2 size={19} />
          </IconButton>
          <IconButton
            title="다시 실행 (Ctrl+Shift+Z)"
            disabled={!history.redo}
            onClick={() => historyMove(false)}
          >
            <Redo2 size={19} />
          </IconButton>
        </div>
        <button className="button secondary ai-top-button" onClick={()=>{aiPreviewRef.current=null;setAiStartTab("plan");setModal("ai");}} title="AI 편집 명령 및 MCP 연결">
          <Sparkles size={16}/> AI 명령 {mcpBridge.status==="연결됨"&&<span className="ai-connected-dot" title={mcpBridge.status}/>}
        </button>
        <button
          className="button secondary"
          onClick={() => {
            setScript("");
            setModal("script");
          }}
        >
          <FileText size={16} /> 대본 입력
        </button>
        <button
          className="button primary"
          disabled={!!busy}
          onClick={() => {setExportRange("");setModal("export");}}
        >
          <Download size={17} /> 내보내기 <ChevronDown size={14} />
        </button>
        </div>
      </header>
      <div className={`editor-grid multi-frame-grid mobile-pane-${mobilePane}${leftCollapsed?" navigator-collapsed":""}${rightCollapsed?" inspector-collapsed":""}`} style={{"--nav-width":leftWidth+"px","--prop-width":rightWidth+"px"} as CSSProperties} inert={!!(modal||cutoutTarget||effectTarget)}>
        <aside className={"left-panel navigator-panel navigator-"+leftTab} aria-label="슬라이드 및 레이어">
          <div className="panel-tabs navigator-tabs" aria-label="작업 탐색">
            <button className={leftTab!=="media"?"current":""} aria-pressed={leftTab!=="media"} onClick={()=>openLeft("slides")}><Layers size={15}/> 구성</button>
            <button className={leftTab==="media"?"current":""} aria-pressed={leftTab==="media"} onClick={()=>openLeft("media")}><ImageIcon size={15}/> 에셋</button>
          </div>
          {leftTab !== "media" ? (
            <div className="navigator-content">
              <section className="left-slides" aria-label="슬라이드 패널">
              <div className="panel-intro">
                <div>
                  <h2>슬라이드 <span className="panel-number">{draft.slides.length}</span></h2>
                </div>
                <div className="slide-intro-actions">
                  <button className="button secondary preset-mobile-entry" onClick={()=>openTemplateGallery("all")}><LayoutTemplate size={16}/> 템플릿</button>
                  <IconButton title="슬라이드 추가" onClick={createSlideFromTemplate}>
                    <Plus size={21} />
                  </IconButton>
                </div>
              </div>
              <div className="template-entry"><div className="template-mini-actions"><button className="button secondary" onClick={()=>setModal("batch")}><Settings2 size={14}/> 일괄 편집</button><button className="button secondary" onClick={()=>{setPersonalName(draft.name);setModal("save-template");}}><LayoutTemplate size={14}/> 프리셋 저장</button></div>
                {defaultThemeRef(draft)&&<div className="active-theme-card"><LayoutTemplate size={16}/><span><small>현재 템플릿</small><strong>{themeName(defaultThemeRef(draft))??draft.name}</strong></span><button type="button" className="text-button" onClick={()=>openTemplateGallery("all",true,"replace")}>변경</button></div>}
                <button className="button secondary full" onClick={()=>openTemplateGallery("all",!!defaultThemeRef(draft))}><LayoutTemplate size={17}/> {defaultThemeRef(draft)?"템플릿 페이지 보기":"템플릿 선택"}</button>
              </div>
              <div className="slide-list">
                {draft.slides.map((s, i) => (
                  <div key={s.id} className={"slide-tree-node"+(s.id===slide.id?" active-tree-node":"")}><div
                    key={s.id}
                    tabIndex={0}
                    role="button"
                    aria-label={"슬라이드 " + (i + 1)}
                    aria-pressed={s.id===slide.id}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") selectSlide(s.id);
                    }}
                    className={
                      "slide-item" + (s.id === slide.id ? " picked" : "")
                    }
                    onClick={() => selectSlide(s.id)}
                    draggable
                    onDragStart={(e) => {
                      dragged.current = i;
                      e.dataTransfer.setData("text/plain", String(i));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragged.current !== null)
                        moveSlide(dragged.current, i);
                      dragged.current = null;
                    }}
                    onDragEnd={() => (dragged.current = null)}
                  >
                    <div className="slide-index">
                      <GripVertical size={14} />
                      <span>{String(i + 1).padStart(2, "0")}</span>
                    </div>
                    <SlideThumb slide={s} height={draft.height} urls={urls} selected={s.id === slide.id} width={42} />
                    <div className="slide-info">
                      <strong>{slideTitle(s).replace(/\n/g," ").slice(0,42)}</strong>
                      <span>{layoutNames[s.layout]}</span>
                      <div
                        className="slide-actions"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <IconButton
                          title="위로 이동"
                          onClick={() => moveSlide(i, i - 1)}
                          disabled={i === 0}
                        >
                          <ArrowUp size={13} />
                        </IconButton>
                        <IconButton
                          title="아래로 이동"
                          onClick={() => moveSlide(i, i + 1)}
                          disabled={i === draft.slides.length - 1}
                        >
                          <ArrowDown size={13} />
                        </IconButton>
                        <IconButton
                          title="복제"
                          onClick={() => duplicate(s.id)}
                        >
                          <Copy size={13} />
                        </IconButton>
                        <IconButton
                          title="삭제"
                          onClick={() => remove(s.id)}
                          disabled={draft.slides.length === 1}
                        >
                          <Trash2 size={13} />
                        </IconButton>
                      </div>
                    </div>
                  </div>
                  {s.id===slide.id&&<><button className="tree-layer-toggle" aria-expanded={treeExpanded} onClick={()=>setTreeExpanded(v=>!v)}><ChevronDown size={13} className={treeExpanded?"":"tree-closed"}/>레이어 {layers.length+(slide.layout!=="freeform"?4+(["split-top","split-bottom","split-left","split-right","full-bg"].includes(slide.layout)?1:0):0)}</button>{treeExpanded&&layerPanel}</>}
                  </div>
                ))}
              </div>
              <div className="left-bottom">
                {!privateCloudReady&&<button className="button secondary full template-open" onClick={()=>setModal("cloud")}><CloudDownload size={16}/> 개인 에셋 팩 가져오기</button>}
                {defaultThemeRef(draft)&&<button className="button secondary full" onClick={createSlide}>빈 슬라이드 추가</button>}
                <button className="button add-slide" onClick={createSlideFromTemplate}>
                  <Plus size={17} /> {defaultThemeRef(draft)?"템플릿 페이지 추가":"슬라이드 추가"}
                </button>
              </div>
              </section>

            </div>
          ) : (
            <>
              <div className="media-subtabs" aria-label="미디어 유형">
                <button
                  className={mediaTab === "photos" ? "current" : ""}
                  onClick={() => setMediaTab("photos")}
                >
                  사진
                </button>
                <button
                  className={mediaTab === "assets" ? "current" : ""}
                  onClick={() => setMediaTab("assets")}
                >
                  에셋
                </button>
                <button
                  className={mediaTab === "shapes" ? "current" : ""}
                  onClick={() => setMediaTab("shapes")}
                >
                  도형
                </button>
              </div>
              {mediaTab === "assets" ? (
                <>
                  {assetStatus && <p className="asset-status">{assetStatus}</p>}
                  {!privateCloudReady&&<button className="button secondary cloud-assets-button" onClick={()=>setModal("cloud")}><CloudDownload size={16}/> 개인 에셋 팩 가져오기</button>}
                  <AssetLibrary
                    assets={catalog.assets}
                    onImport={(files, mode) => registerAssets(files, mode)}
                    onPlace={placeLibraryAsset}
                  />
                </>
              ) : mediaTab === "shapes" ? (
                <ShapeLibrary onAdd={addPresetShape} />
              ) : (
                <>
                  <div className="panel-intro">
                    <div>
                      <h2>미디어 서랍</h2>
                      <p>로컬 이미지 {photos.length}개</p>
                    </div>
                    <IconButton
                      title="사진 업로드"
                      onClick={() => fileInput.current?.click()}
                    >
                      <Upload size={19} />
                    </IconButton>
                  </div>
                  <div className="media-scroll">
                    <button
                      className={"upload-zone" + (dragOver ? " dragging" : "")}
                      onClick={() => fileInput.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOver(false);
                        void addFiles(e.dataTransfer.files);
                      }}
                    >
                      <ImageIcon size={27} />
                      <strong><span className="desktop-note">사진을 끌어다 놓기</span><span className="mobile-note">사진 선택</span></strong>
                      <span><span className="desktop-note">또는 클릭하여 파일 선택</span><span className="mobile-note">사진 보관함 또는 파일에서 추가</span></span>
                    </button>
                    <button
                      className="button secondary full"
                      disabled={!photos.length}
                      onClick={() => mutate(cmd.autoMatch)}
                    >
                      파일명 순 자동 매칭
                    </button>
                    <div className="media-grid">
                      {photos.map((m) => (
                        <div className="media-card" key={m.id}>
                          <button
                            className="media-image"
                            title="사진 슬롯에 적용"
                            onClick={() => applyMedia(m)}
                          >
                            <PhotoThumbnail src={urls[m.id]} name={m.name} width={m.width} height={m.height} />
                          </button>
                          <div className="media-caption">
                            <span title={m.name}>{m.name}</span>
                            <IconButton
                              title="자유 레이어로 추가"
                              onClick={() => addLayer(m)}
                            >
                              <Plus size={15} />
                            </IconButton>
                          </div>
                        </div>
                      ))}
                    </div>
                    {photos.length === 0 && (
                      <p className="empty-note">
                        업로드한 사진을 클릭하면 선택한 슬라이드에 적용됩니다.
                      </p>
                    )}
                  </div>
                </>
              )}
            </>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              void addFiles(e.target.files ?? []);
              e.target.value = "";
            }}
          />
          <input ref={directImageInput} type="file" multiple accept="image/*" hidden aria-label="캔버스에 이미지 삽입" onChange={e=>{if(slide)void importCanvasImages(Array.from(e.target.files??[]),slide.id);e.target.value="";}}/>
          <input ref={frameInput} type="file" hidden aria-label="프레임에 사진 넣기"
            accept="image/png,image/webp,image/jpeg,image/avif,image/heic,image/heif"
            onChange={e=>{const file=e.target.files?.[0],target=frameTarget.current;e.target.value="";frameTarget.current=null;if(file&&target)void replaceLayerPhoto(file,target);}}/>
          <div className="panel-resize-handle right-edge" role="separator" aria-label="왼쪽 패널 너비 조절" aria-orientation="vertical" onPointerDown={e=>resizeSide(e,"left")}/>
        </aside>
        <main className="workspace artboard-workspace">
          <div className="workspace-toolbar">
            <div className="ratio-group">
              <IconButton title={leftCollapsed?"왼쪽 패널 열기":"왼쪽 패널 접기"} onClick={()=>setLeftCollapsed(v=>!v)}><PanelLeft size={16}/></IconButton>
              <span className="toolbar-label">프레임</span>
              <div className="segmented">
                <button
                  className={draft.height === 1350 ? "selected" : ""}
                  onClick={() => mutate((d) => cmd.setRatio(d, 1350))}
                >
                  4:5
                </button>
                <button
                  className={draft.height === 1440 ? "selected" : ""}
                  onClick={() => mutate((d) => cmd.setRatio(d, 1440))}
                >
                  3:4
                </button>
              </div>
              <span className="dimension-label">1080 × {draft.height}</span>
            </div>
            <div className="workspace-toolbar-right">
              <div className="workspace-tool-group" aria-label="요소 편집">
              <IconButton title={seamless?"프레임 간격 표시":"심리스 연결 보기"} active={seamless} onClick={()=>{setViewMode("strip");setSeamless(v=>!v);}}><Rows3 size={18}/></IconButton>
              <button type="button" className="button secondary cutout-entry" title="이미지 편집 작업실" onClick={()=>void openEffects()}><Sparkles size={17}/><span>이미지 편집</span></button>
              </div>
              <div className="workspace-tool-group" aria-label="페이지 도구">
              <IconButton title="템플릿 선택" onClick={()=>openTemplateGallery("all",!!defaultThemeRef(draft))}><LayoutTemplate size={19}/></IconButton>
              <IconButton title="구도 검토" onClick={()=>setModal("composition")}><ScanLine size={18}/></IconButton>
              <IconButton title="전체 시안 검수" onClick={()=>{aiPreviewRef.current=null;setAiStartTab("review");setModal("ai");}}><Grid2X2 size={16}/></IconButton>
              </div>
              <div className="workspace-tool-group workspace-view-tools" aria-label="보기 도구">
              <select className="workspace-view-select" aria-label="캔버스 보기" value={viewMode} onChange={e=>{setViewMode(e.target.value as typeof viewMode);setSeamless(false);setZoomMode(e.target.value==="strip"?"overview":"all");}}><option value="strip">가로 배열</option><option value="grid">격자 배열</option><option value="free">자유 배치</option></select>
              {viewMode==="grid"&&<select className="workspace-view-select" aria-label="격자 열 수" value={gridColumnChoice} onChange={e=>setGridColumnChoice(Number(e.target.value))}><option value={0}>자동 열</option>{[2,3,4,5,6].map(n=><option key={n} value={n}>{n}열</option>)}</select>}
              <button
                className={"button guide-button " + (guides ? "on" : "")}
                aria-label="안전 가이드" aria-pressed={guides}
                onClick={() => setGuides((v) => !v)}
              >
                <Grid2X2 size={15} /> <span className="guide-label">안전 가이드</span>{" "}
                <span className="switch">
                  <i />
                </span>
              </button>
              <IconButton title="전체 프레임 맞춤 (Shift+1)" onClick={()=>fitView("all")}><Grid2X2 size={16}/></IconButton>
              <IconButton title="화면에 맞춤" onClick={()=>fitView("focus")}><Maximize size={16}/></IconButton>
              <IconButton title={rightCollapsed?"오른쪽 패널 열기":"오른쪽 패널 접기"} onClick={()=>setRightCollapsed(v=>!v)}><PanelRight size={16}/></IconButton>
              </div>
            </div>
          </div>
          <div ref={viewport} className={`canvas-viewport artboard-viewport${canvasOver?" asset-drag-over":""}${tool==="hand"||spacePan?" hand-tool":""}${isPanning?" panning":""}`} aria-label="멀티 프레임 캔버스"
            onPointerDownCapture={panStart} onPointerMoveCapture={panMove} onPointerUpCapture={panEnd} onPointerCancelCapture={panEnd}
            onDragOver={e=>{if(e.dataTransfer.types.includes("Files")||e.dataTransfer.types.includes(ASSET_DRAG_TYPE)||e.dataTransfer.types.includes("text/html")||e.dataTransfer.types.includes("text/uri-list")){e.preventDefault();e.dataTransfer.dropEffect="copy";setCanvasOver(true);}}}
            onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setCanvasOver(false);}}
            onDrop={e=>void dropOnCanvas(e)}
            onPointerDown={e=>{if(e.target===e.currentTarget||(e.target as HTMLElement).classList.contains("artboard-stage"))selectElement(null);}}>
            <div className={"artboard-stage view-"+viewMode+(seamless?" seamless-stage":"")} style={{gap:frameGap,...(viewMode==="grid"?{gridTemplateColumns:"repeat("+gridCols+",max-content)"}:viewMode==="free"?{width:Math.max(1,...draft.slides.map((p,i)=>freePoint(p.id,i).x+1120))*scale+48,height:Math.max(1,...draft.slides.map((p,i)=>freePoint(p.id,i).y+draft.height+85))*scale+48}: {})}}>
              {draft.slides.map((page,i)=>{
                const active=page.id===slide.id;
                return <section key={page.id} data-workspace-frame={page.id} data-slide-index={i+1} className={"workspace-artboard"+(active?" active-artboard":"")} style={{width:1080*scale,...(viewMode==="free"?{left:24+freePoint(page.id,i).x*scale,top:24+freePoint(page.id,i).y*scale}:{})}} aria-label={"프레임 "+(i+1)}>
                  <button className="artboard-label" aria-label={"프레임 "+(i+1)+" 선택"} aria-pressed={active} onPointerDown={e=>{if(viewMode!=="free"||e.button!==0||tool==="hand"||spacePan)return;const start=freePoint(page.id,i),x=e.clientX,y=e.clientY;let moved=false;const move=(ev:PointerEvent)=>{if(Math.abs(ev.clientX-x)+Math.abs(ev.clientY-y)<4&&!moved)return;moved=true;setFreePositions(p=>({...p,[page.id]:{x:Math.max(0,start.x+(ev.clientX-x)/scale),y:Math.max(0,start.y+(ev.clientY-y)/scale)}}));};const stop=()=>{window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",stop);window.removeEventListener("pointercancel",stop);if(moved)setFreePositions(p=>{try{localStorage.setItem("carousel-frame-layout:"+draft.id,JSON.stringify(p));}catch{}return p;});};window.addEventListener("pointermove",move);window.addEventListener("pointerup",stop);window.addEventListener("pointercancel",stop);}} onClick={()=>selectSlide(page.id,false)} onDoubleClick={()=>{selectSlide(page.id,false);fitView("focus");}}>
                    <span>{String(i+1).padStart(2,"0")}</span><span>{layoutNames[page.layout]}</span><span className="artboard-size">1080 × {draft.height}</span>
                  </button>
                  <div className="canvas-frame" style={{width:1080*scale,height:draft.height*scale}} onPointerDown={e=>{if(activeFrameRef.current!==page.id&&!(e.target as HTMLElement).closest("[data-element]"))selectFrameElement(page.id,null);}}>
                    <div className="canvas-transform" style={{transform:"scale("+scale+")"}}>
                      <SlideCanvas slide={page} height={draft.height} urls={urls} scale={scale} interactive guides={active&&guides} selection={active?selection:null} selectedLayerIds={active?multiIds:undefined} cropLayerId={active&&cropLayer?.slideId===page.id?cropLayer.id:undefined} handlers={canvasHandlers[page.id]} textSelection={active&&richSelection?.slideId===page.id&&richSelection.draftId===draft.id&&richSelection.range.end>richSelection.range.start?richSelection:null}/>
                    </div>
                  </div>
                </section>;
              })}
            </div>
          </div>
          <div className="workspace-footer">
            <div className="pagination">
              <IconButton
                title="이전 슬라이드"
                disabled={index === 0}
                onClick={() => selectSlide(draft.slides[index - 1].id)}
              >
                <ChevronLeft size={18} />
              </IconButton>
              <strong>{String(index + 1).padStart(2, "0")}</strong>
              <span>/ {String(draft.slides.length).padStart(2, "0")}</span>
              <IconButton
                title="다음 슬라이드"
                disabled={index === draft.slides.length - 1}
                onClick={() => selectSlide(draft.slides[index + 1].id)}
              >
                <ChevronRight size={18} />
              </IconButton>
            </div>
            <div className="workspace-tool-dock" aria-label="캔버스 도구">
              <IconButton title="선택 도구 (V)" active={tool==="select"&&!spacePan} onClick={()=>setTool("select")}><MousePointer2 size={18}/></IconButton>
              <IconButton title="손 도구 (H / Space)" active={tool==="hand"||spacePan} onClick={()=>setTool("hand")}><Hand size={18}/></IconButton>
              <span className="dock-separator"/>
              <IconButton title="자유 텍스트 추가" onClick={()=>{setTool("select");addFreeText();}}><Type size={19}/></IconButton>
              <IconButton title="도형 추가" onClick={()=>{setTool("select");openLeft("media");setMediaTab("shapes");}}><Shapes size={18}/></IconButton>
              <IconButton title="이미지 바로 삽입 (드래그 또는 붙여넣기)" onClick={()=>{setTool("select");directImageInput.current?.click();}}><FileImage size={18}/></IconButton>
              <IconButton title="사진 프레임 추가" onClick={()=>{setTool("select");addPhotoFrame();}}><ImageIcon size={18}/></IconButton>
              <IconButton title="새 슬라이드 프레임" onClick={createSlideFromTemplate}><Square size={18}/></IconButton>
            </div>
            <div className="zoom-control artboard-zoom">
              <IconButton title="축소" onClick={()=>setActualZoom(scale/1.2)}><Minus size={15}/></IconButton>
              <select aria-label="미리보기 확대" value={String(Math.round(scale*100))} onChange={e=>setActualZoom(Number(e.target.value)/100)}>
                {[...new Set([3,5,10,15,20,25,33,50,67,75,100,150,200,Math.round(scale*100)])].sort((a,b)=>a-b).map(v=><option value={v} key={v}>{v}%</option>)}
              </select>
              <IconButton title="확대" onClick={()=>setActualZoom(scale*1.2)}><Plus size={15}/></IconButton>
            </div>
          </div>
        </main>
        <aside className="right-panel" aria-label="속성 패널">
          <div className="panel-resize-handle left-edge" role="separator" aria-label="오른쪽 패널 너비 조절" aria-orientation="vertical" onPointerDown={e=>resizeSide(e,"right")}/>
          <div className="panel-tabs inspector-tabs" aria-label="속성 탭">
            <button
              className={rightTab === "design" ? "current" : ""}
              onClick={() => setRightTab("design")}
            >
              <Settings2 size={14} /> 슬라이드
            </button>
            <button className={rightTab==="edit"?"current":""} disabled={!selection} onClick={()=>setRightTab("edit")}><PanelRight size={15}/> 속성</button>
          </div>
          <div className="inspector-scroll" ref={inspectorScroll}>
            {rightTab==="edit"&&multiLayers.length>1 ? <>
              <div className="selected-inspector-head"><div className="selected-inspector-kind"><Layers size={17}/></div><div><small>다중 선택 · 같은 프레임</small><strong>{multiLayers.length}개 레이어</strong></div></div>
              <Section title="배치">
                <div className="compact-align-row">
                  {([[AlignStartVertical,"left","왼쪽"],[AlignCenterVertical,"center-x","가로 중앙"],[AlignEndVertical,"right","오른쪽"],[AlignStartHorizontal,"top","위쪽"],[AlignCenterHorizontal,"center-y","세로 중앙"],[AlignEndHorizontal,"bottom","아래쪽"]] as const).map(([Icon,target,label])=><IconButton key={target} title={"선택 레이어 "+label+" 정렬"} disabled={movableLayers.length<2} onClick={()=>alignBulk(target)}><Icon size={16}/></IconButton>)}
                </div>
                {bulkBounds&&<div className="property-pairs">
                  {(["x","y"] as const).map(axis=><NumberScrub key={axis} label={"다중 "+axis.toUpperCase()+" 위치"} prefix={axis.toUpperCase()} className="property-value" value={bulkBounds[axis]} onChange={v=>setBulkAxis(axis,v)} begin={begin} end={end}/>)}
                  <NumberScrub label="다중 너비" prefix="W" className="property-value" value={bulkBounds.right-bulkBounds.x} readOnly/>
                  <NumberScrub label="다중 높이" prefix="H" className="property-value" value={bulkBounds.bottom-bulkBounds.y} readOnly/>
                </div>}
                <div className="property-inline"><button className="button secondary" disabled={movableLayers.length<3} onClick={()=>distributeBulk("x")}>가로 간격 균등</button><button className="button secondary" disabled={movableLayers.length<3} onClick={()=>distributeBulk("y")}>세로 간격 균등</button></div>
              </Section>
              <Section title="선택 레이어"><label className="group-name-label">그룹 이름<input value={newGroupName} placeholder="그룹" onChange={e=>setNewGroupName(e.target.value)}/></label><div className="group-actions"><button className="button secondary" onClick={()=>{mutate(d=>groupLayers(d,slide.id,movableLayers.map(l=>l.id),newGroupName||"그룹"));setNewGroupName("");}} disabled={movableLayers.length<2}><Layers size={14}/> 그룹 만들기</button><button className="button secondary" onClick={()=>mutate(d=>ungroupLayers(d,slide.id,multiIds))} disabled={!multiLayers.some(l=>l.groupId)}>그룹 해제</button></div><p className="layer-control-note">Shift로 선택을 추가·해제합니다. 선택한 레이어는 함께 이동할 수 있습니다. 잠금·숨김 레이어는 변경하지 않습니다.</p><button className="button danger full" disabled={!movableLayers.length} onClick={removeBulk}><Trash2 size={15}/> 선택 레이어 삭제</button></Section>
            </> : rightTab==="edit"&&selectedLayer ? (
              <>
                <div className="selected-inspector-head">
                  <div className="selected-inspector-kind">{selectedLayer.kind==="text"?<Type size={17}/>:selectedLayer.kind==="shape"?<Shapes size={17}/>:<ImageIcon size={17}/>}</div>
                  <div><small>{selectedLayer.kind==="text"?"텍스트":selectedLayer.kind==="shape"?"도형":"이미지"} 편집</small>
                    <strong title={layerLabel(selectedLayer,draft)}>{layerLabel(selectedLayer,draft)}</strong></div>
                  <IconButton title="레이어 목록" onClick={()=>openLeft("layers")}><Layers size={17}/></IconButton>
                </div>
                <div className="inspector-layer-toolbar">
                  {layerOrderControls(selectedLayer)}
                  <div className="inspector-layer-flags" aria-label="레이어 설정">
                    <IconButton title="레이어 복제" onClick={duplicateSelectedLayer}><Copy size={15}/></IconButton>
                    <IconButton title={selectedLayer.locked?"잠금 해제":"잠금"} active={!!selectedLayer.locked} onClick={()=>mutate(d=>cmd.setLayerFlags(d,slide.id,selectedLayer.id,{locked:!selectedLayer.locked}))}>{selectedLayer.locked?<Lock size={15}/>:<Unlock size={15}/>}</IconButton>
                    <IconButton title={selectedLayer.hidden?"표시":"숨기기"} active={!!selectedLayer.hidden} onClick={()=>mutate(d=>cmd.setLayerFlags(d,slide.id,selectedLayer.id,{hidden:!selectedLayer.hidden}))}>{selectedLayer.hidden?<EyeOff size={15}/>:<Eye size={15}/>}</IconButton>
                  </div>
                </div>
                  <>
                    {(selectedLayer.locked||selectedLayer.hidden)&&<p className="layer-control-note inspector-locked-note">잠금을 해제하거나 표시하면 편집할 수 있습니다.</p>}
                    <fieldset className={"layer-controls-disabled inspector-kind-"+selectedLayer.kind} disabled={!!selectedLayer.locked || !!selectedLayer.hidden}>
                    <div className="geometry-properties"><Section title="배치">
                      <div className="compact-align-row" aria-label="캔버스 기준 정렬">
                        {([[AlignStartVertical,"left","왼쪽"],[AlignCenterVertical,"center-x","가로 중앙"],[AlignEndVertical,"right","오른쪽"],[AlignStartHorizontal,"top","위쪽"],[AlignCenterHorizontal,"center-y","세로 중앙"],[AlignEndHorizontal,"bottom","아래쪽"]] as const).map(([Icon,target,label])=><IconButton key={target} title={"캔버스 "+label+" 정렬"} onClick={()=>mutate(d=>cmd.alignLayer(d,slide.id,selectedLayer.id,target))}><Icon size={16}/></IconButton>)}
                      </div>
                      <div className="property-pairs">
                        {(["x","y","width","height","rotation","opacity"] as const).map(k=><NumberScrub key={selectedLayer.id+k}
                          className="property-value" prefix={{x:"X",y:"Y",width:"W",height:"H",rotation:<RotateCcw size={13}/>,opacity:"%"}[k]}
                          label={{x:"X 위치",y:"Y 위치",width:"박스 너비",height:"박스 높이",rotation:"회전 각도",opacity:"투명도"}[k]}
                          min={k==="width"||k==="height"?(selectedLayer.kind==="shape"?1:20):k==="opacity"?0:undefined} max={k==="opacity"?100:undefined} step={k==="rotation"?.1:1}
                          scrubStep={k==="rotation"?1:undefined} unit={k==="rotation"?"°":k==="opacity"?"%":undefined}
                          value={k==="opacity"?Math.round(selectedLayer.opacity*100):selectedLayer[k]}
                          begin={begin} end={end} onChange={n=>layerChange(selectedLayer.id,{[k]:k==="opacity"?n/100:n})}/>)}
                      </div>
                      <div className="property-inline transform-actions">
                        <button className="icon-button" aria-label="비율 유지" title="비율 유지" aria-pressed={!!selectedLayer.lockAspect} onClick={()=>mutate(d=>cmd.setLayerFlags(d,slide.id,selectedLayer.id,{lockAspect:!selectedLayer.lockAspect}))}>{selectedLayer.lockAspect?<Link2 size={15}/>:<Unlink2 size={15}/>}</button>
                        <span className="transform-action-divider"/>
                        <button className="icon-button" aria-label="가로 반전" title="가로 반전" aria-pressed={!!selectedLayer.flipX} onClick={()=>layerChange(selectedLayer.id,{flipX:!selectedLayer.flipX})}><FlipHorizontal2 size={15}/></button>
                        <button className="icon-button" aria-label="세로 반전" title="세로 반전" aria-pressed={!!selectedLayer.flipY} onClick={()=>layerChange(selectedLayer.id,{flipY:!selectedLayer.flipY})}><FlipVertical2 size={15}/></button>
                        <button className="icon-button" aria-label="회전 초기화" title="회전 초기화" onClick={()=>layerChange(selectedLayer.id,{rotation:0})}><RotateCcw size={15}/></button>
                      </div>
                    </Section></div>
                    {isImageLayer(selectedLayer)&&selectedLayer.assetId&&!selectedLayer.locked&&!selectedLayer.hidden&&<Section title="이미지 효과 · 분리">{effectsControl(selectedLayer.photoEffects)}</Section>}
                    {isImageLayer(selectedLayer)&&selectedLayer.assetId&&<Section title="원본 · 크롭"><button className="button secondary full" onClick={()=>void smartCropSelected()}>사진 중심 자동 크롭</button>{selectedLayer.originalAssetId&&<button className="button secondary full" onClick={restoreOriginal}><RotateCcw size={14}/> 원본 사진 복원</button>}<button aria-pressed={cropLayer?.id===selectedLayer.id&&cropLayer.slideId===slide.id} className="button secondary full" onClick={()=>setCropLayer(v=>v?.slideId===slide.id&&v.id===selectedLayer.id?null:{slideId:slide.id,id:selectedLayer.id})}>{cropLayer?.id===selectedLayer.id?"크롭 편집 완료":"캔버스에서 크롭 편집"}</button></Section>}
                    {selectedLayer.kind === "text" ? <>
                      <TextInspector title="텍스트" value={layerType!.value} range={layerType!.range} mixed={layerType!.mixed} begin={begin} end={end} box extras={<>
                        <div className="inspector-property-row auto-fit-row">
                          <span className="inspector-property-label">자동 글자 맞춤</span>
                          <button className="button secondary auto-fit-status" aria-pressed={!!selectedLayer.autoFit} aria-label={"자동 글자 맞춤 "+(selectedLayer.autoFit?"켜짐":"꺼짐")} onClick={()=>mutate(d=>cmd.setTextAutoFit(d,slide.id,selectedLayer.id,!selectedLayer.autoFit))}>{selectedLayer.autoFit?"켜짐":"꺼짐"}</button>
                        </div>
                        {fitResult?.id===selectedLayer.id&&<p className="layer-control-note auto-fit-detail">실제 크기 {fitResult.size}px{fitResult.overflow?" · 박스 밖으로 넘침":""}</p>}
                      </>}
                        onChange={patch=>mutate(d=>cmd.editTextLayerStyle(d,slide.id,selectedLayer.id,patch,layerType!.range))}/>
                    </> : selectedLayer.kind === "shape" ? (
                      <ShapeInspector
                        layer={selectedLayer}
                        begin={begin}
                        end={end}
                        onChange={(patch) =>
                          mutate((d) =>
                            cmd.updateShapeProps(
                              d,
                              slide.id,
                              selectedLayer.id,
                              patch,
                            ),
                          )
                        }
                      />
                    ) : (
                      <Section title="사진 속성">
                        <button className="button secondary full" aria-pressed={!!selectedLayer.outline} onClick={()=>layerChange(selectedLayer.id,{outline:selectedLayer.outline?null:{width:14,color:"#FFFFFF",offsetX:0,offsetY:0}})}>피사체 외곽선 · {selectedLayer.outline?"켜짐":"꺼짐"}</button>
                        {selectedLayer.outline&&<>
                          <Range label="외곽선 두께" unit="px" value={selectedLayer.outline.width} min={0} max={80} onChange={width=>layerChange(selectedLayer.id,{outline:{...selectedLayer.outline!,width}})} begin={begin} end={end}/>
                          <ColorField label="외곽선 색" value={selectedLayer.outline.color} onChange={color=>layerChange(selectedLayer.id,{outline:{...selectedLayer.outline!,color}})} begin={begin} end={end}/>
                          <Range label="외곽선 X" unit="px" value={selectedLayer.outline.offsetX} min={-120} max={120} onChange={offsetX=>layerChange(selectedLayer.id,{outline:{...selectedLayer.outline!,offsetX}})} begin={begin} end={end}/>
                          <Range label="외곽선 Y" unit="px" value={selectedLayer.outline.offsetY} min={-120} max={120} onChange={offsetY=>layerChange(selectedLayer.id,{outline:{...selectedLayer.outline!,offsetY}})} begin={begin} end={end}/>
                          <p className="layer-control-note">투명 PNG의 알파 경계를 사용합니다. 불투명 사진은 사각형 외곽선으로 표시됩니다.</p>
                        </>}
                        <label className="button secondary full template-photo-replace"><Upload size={16}/> {selectedLayer.assetId ? "사진 바꾸기" : "사진 넣기"}
                          <input type="file" accept="image/png,image/webp,image/jpeg,image/avif,image/heic,image/heif" onChange={e=>{
                            const file=e.target.files?.[0];e.target.value="";
                            if(file)void replaceLayerPhoto(file,{draftId:draft.id,slideId:slide.id,layerId:selectedLayer.id});
                          }}/>
                        </label>
                        {selectedLayer.mask && <div className="layer-tools"><button className="button secondary" onClick={()=>layerChange(selectedLayer.id,{mask:null})}>사진 마스크 해제</button></div>}
                        {selectedLayer.opinionRole==="photo"&&<label className="shape-direction-label">사진 맞춤
                          <select aria-label="사진 맞춤" value={selectedLayer.crop?.fit??"cover"} onChange={e=>layerChange(selectedLayer.id,{crop:{...(selectedLayer.crop??legacyCrop),fit:e.target.value as "cover"|"contain",zoom:1}})}>
                            <option value="cover">채우기 · 크롭</option><option value="contain">원본 전체 표시</option>
                          </select>
                        </label>}
                        {selectedLayer.frame && !selectedLayer.mask && selectedLayer.opinionRole!=="photo" && <>
                          <button className="button secondary full" aria-pressed={!!selectedLayer.frame.cutout} onClick={()=>layerChange(selectedLayer.id,{frame:{...selectedLayer.frame!,cutout:!selectedLayer.frame!.cutout},crop:{...(selectedLayer.crop??legacyCrop),fit:selectedLayer.frame!.cutout?"cover":"contain"}})}>투명 사진 배경 · {selectedLayer.frame.cutout?"켜짐":"꺼짐"}</button>
                          {selectedLayer.frame.cutout ? <p className="layer-control-note">투명 PNG/WebP의 실제 외곽선을 사용합니다. 일반 JPG의 배경을 자동 제거하지는 않습니다.</p> :
                            <Range label="프레임 곡률" unit="px" value={selectedLayer.frame.radius} min={0} max={520} onChange={radius=>layerChange(selectedLayer.id,{frame:{...selectedLayer.frame!,radius}})} begin={begin} end={end}/>}
                          <Range label={selectedLayer.frame.cutout?"누끼 테두리":"프레임 테두리"} unit="px" value={selectedLayer.frame.borderWidth} min={0} max={60} onChange={borderWidth=>layerChange(selectedLayer.id,{frame:{...selectedLayer.frame!,borderWidth}})} begin={begin} end={end}/>
                          {!selectedLayer.frame.cutout&&<ColorField label="프레임 배경색" value={selectedLayer.frame.background} begin={begin} end={end} onChange={background=>layerChange(selectedLayer.id,{frame:{...selectedLayer.frame!,background}})}/>}
                          <ColorField label="프레임 테두리색" value={selectedLayer.frame.borderColor} begin={begin} end={end} onChange={borderColor=>layerChange(selectedLayer.id,{frame:{...selectedLayer.frame!,borderColor}})}/>
                        </>}
                        <Range
                          label="크롭 X"
                          value={(selectedLayer.crop ?? legacyCrop).x}
                          min={0}
                          max={100}
                          unit="%"
                          onChange={(x) =>
                            layerChange(selectedLayer.id, {
                              crop: {
                                ...(selectedLayer.crop ?? legacyCrop),
                                x,
                                fit: selectedLayer.opinionRole==="photo"?(selectedLayer.crop?.fit??"cover"):selectedLayer.frame?.cutout ? "contain" : "cover",
                              },
                            })
                          }
                          begin={begin}
                          end={end}
                        />
                        <Range
                          label="크롭 Y"
                          value={(selectedLayer.crop ?? legacyCrop).y}
                          min={0}
                          max={100}
                          unit="%"
                          onChange={(y) =>
                            layerChange(selectedLayer.id, {
                              crop: {
                                ...(selectedLayer.crop ?? legacyCrop),
                                y,
                                fit: selectedLayer.opinionRole==="photo"?(selectedLayer.crop?.fit??"cover"):selectedLayer.frame?.cutout ? "contain" : "cover",
                              },
                            })
                          }
                          begin={begin}
                          end={end}
                        />
                        <Range
                          label="크롭 확대"
                          value={(selectedLayer.crop ?? legacyCrop).zoom}
                          min={1}
                          max={5}
                          step={0.05}
                          unit="×"
                          onChange={(zoom) =>
                            layerChange(selectedLayer.id, {
                              crop: {
                                ...(selectedLayer.crop ?? legacyCrop),
                                zoom,
                                fit: selectedLayer.opinionRole==="photo"?(selectedLayer.crop?.fit??"cover"):selectedLayer.frame?.cutout ? "contain" : "cover",
                              },
                            })
                          }
                          begin={begin}
                          end={end}
                        />
                        <button
                          className="button secondary full"
                          onClick={() =>
                            layerChange(selectedLayer.id, {
                              crop: { x: 50, y: 50, zoom: 1, fit: selectedLayer.opinionRole==="photo"?(selectedLayer.crop?.fit??"cover"):selectedLayer.frame?.cutout ? "contain" : "cover" },
                            })
                          }
                        >
                          크롭 초기화
                        </button>
                      </Section>
                    )}
                    <div className="delete-layer-properties"><Section title="레이어 삭제">
                      <button
                        className="button danger full"
                        onClick={() => {
                          mutate((d) =>
                            selectedLayer.kind === "shape"
                              ? cmd.removeShape(d, slide.id, selectedLayer.id)
                              : cmd.removeFloatingElement(
                                  d,
                                  slide.id,
                                  selectedLayer.id,
                                ),
                          );
                          setSelection(null);
        setRichSelection(null);
                        }}
                      >
                        <Trash2 size={16} /> 레이어 삭제
                      </button>
                    </Section></div>
                    </fieldset>
                  </>

              </>
            ) : (
              <>
                <div className="inspector-title">
                  <div>
                    <p>슬라이드 {String(index + 1).padStart(2, "0")}</p>
                    <h2>{rightTab==="edit"&&selection?.kind==="field"?fieldNames[selection.id]+" 편집":rightTab==="edit"&&selection?.kind==="photo"?"사진 편집":"슬라이드 설정"}</h2>
                  </div>
                  <IconButton
                    title="슬라이드 스타일 초기화"
                    onClick={() =>
                      mutate((d) => cmd.resetSlideStyle(d, slide.id))
                    }
                  >
                    <RotateCcw size={17} />
                  </IconButton>
                </div>
                {selection?.kind === "field" && <TextInspector
                  title={fieldNames[selection.id] + " 개별 스타일"}
                  value={fieldType!.value} range={fieldType!.range} mixed={fieldType!.mixed}
                  onChange={patch => mutate(d => cmd.editFieldStyle(d, slide.id, selection.id, patch, fieldType!.range))}
                  onReset={() => mutate(d => cmd.editFieldStyle(d, slide.id, selection.id, null, fieldType!.range))}
                  begin={begin} end={end}
                />}
                {rightTab==="edit"&&selection?.kind==="field"&&<Section title="텍스트 위치 및 박스">
                  <div className="property-pairs">
                    {(["x","y"] as const).map(k=><NumberScrub key={k} className="property-value" prefix={k.toUpperCase()} label={k==="x"?"텍스트 X 위치":"텍스트 Y 위치"} value={slide.offsets[selection.id][k]} begin={begin} end={end} onChange={n=>mutate(d=>cmd.setElementOffset(d,slide.id,selection.id,{...slide.offsets[selection.id],[k]:n}))}/>)}
                    {(["width","height"] as const).map(k=>{const fallback=Math.max(20,k==="width"?fieldElement?.offsetWidth??1080:fieldElement?.offsetHeight??60);return <NumberScrub key={k} className="property-value" prefix={k==="width"?"W":"H"} label={k==="width"?"기본 텍스트 박스 너비":"기본 텍스트 박스 높이"} min={20} max={2880} value={slide.fieldBoxes?.[selection.id]?.[k]} fallback={fallback} placeholder={String(fallback)} begin={begin} end={end} onChange={n=>mutate(d=>cmd.setFieldBox(d,slide.id,selection.id,{[k]:n}))} onEmpty={()=>mutate(d=>cmd.setFieldBox(d,slide.id,selection.id,{[k]:undefined}))}/>;})}
                  </div>
                  <button className="button secondary full" onClick={()=>mutate(d=>cmd.setFieldBox(d,slide.id,selection.id,null))}>자동 박스 크기 복원</button>
                  <p className="layer-control-note">빈 값이면 템플릿이 크기를 자동 조절합니다. 높이를 줄이면 문구가 잘릴 수 있습니다.</p>
                </Section>}
                {rightTab==="edit"&&selection?.kind==="photo"&&slide.photo.assetId&&<Section title="이미지 효과 · 분리">{effectsControl(slide.photo.photoEffects)}</Section>}
                {rightTab==="edit"&&selection?.kind==="photo"&&slide.photo.assetId&&slide.photo.originalAssetId&&<Section title="사진 도구">{slide.photo.originalAssetId&&<button className="button secondary full" onClick={restoreOriginal}>원본 사진 복원</button>}</Section>}
                <Section title="배치 프리셋">
                  <LayoutPicker
                    value={slide.layout}
                    onChange={(l) =>
                      mutate((d) => cmd.applyLayoutPreset(d, slide.id, l))
                    }
                  />
                </Section>
                {slide.opinionLayout&&slide.layout==="freeform"&&<Section title="사견형 자동 배치">
                  <button className="button secondary full" aria-pressed={slide.opinionLayout.auto} disabled={!hasOpinionSlots(slide)}
                    onClick={()=>mutate(d=>cmd.setOpinionAutoLayout(d,slide.id,!slide.opinionLayout!.auto))}>
                    자동 배치 · {slide.opinionLayout.auto?"켜짐":"꺼짐"}
                  </button>
                  <p className="layer-control-note">{slide.opinionLayout.auto?"사진·문구 변경 시 레이어 크기와 간격을 자동 조정합니다. 직접 이동하면 자동 배치가 꺼집니다.":"자동 배치를 켜면 프리셋의 위치와 간격을 다시 맞춥니다."}</p>
                </Section>}
                {slide.layout === "freeform" ? <Section title="자유 배치">
                  <div className="property-inline"><button className="button secondary" onClick={addFreeText}><Type size={14}/> 텍스트 추가</button><button className="button secondary" onClick={addPhotoFrame}><ImageIcon size={14}/> 사진 추가</button></div>
                </Section> : <>
                <Section title="타이포그래피">
                  {rang("제목 크기", "titleSize", 30, 180)}
                  {rang("본문 크기", "bodySize", 20, 100)}
                  {rang("자간", "letterSpacing", -10, 12)}
                  {rang("행간", "lineHeight", 0.9, 2, 0.05, "")}
                  <div className="alignment-row">
                    <label>정렬</label>
                    <div className="segmented align-segment">
                      {(["left", "center", "right"] as const).map((a) => (
                        <button
                          key={a}
                          aria-label={a + " 정렬"}
                          className={slide.style.align === a ? "selected" : ""}
                          onClick={() => styleChange({ align: a })}
                        >
                          {a === "left" ? (
                            <AlignLeft size={16} />
                          ) : a === "center" ? (
                            <AlignCenter size={16} />
                          ) : (
                            <AlignRight size={16} />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </Section>
                <Section title="여백">
                  {rang("좌우 패딩", "paddingX", 20, 220)}
                  {rang("상하 패딩", "paddingY", 20, 240)}
                </Section>
                </>}
                <Section title="컬러">
                  <div className="color-options">
                    {(
                      [
                        ["accent", "강조색"],
                        ["background", "배경색"],
                        ["color", "텍스트"],
                      ] as const
                    ).filter(([key])=>slide.layout!=="freeform"||key==="background").map(([key, label]) => (
                      <ColorField key={key} label={label} value={slide.style[key]} begin={begin} end={end} onChange={color=>styleChange({[key]:color})}/>
                    ))}
                  </div>
                </Section>
                {slide.layout !== "freeform" && <>
                <Section
                  title="사진 크롭"
                  action={
                    <button
                      className="text-button"
                      onClick={() => {
                        openLeft("media");
                      }}
                    >
                      사진 선택
                    </button>
                  }
                >
                  {slide.photo.assetId ? (
                    <>
                      <Range
                        label="X 위치"
                        value={slide.photo.x}
                        min={0}
                        max={100}
                        unit="%"
                        onChange={(x) => photoChange({ x })}
                        begin={begin}
                        end={end}
                      />
                      <Range
                        label="Y 위치"
                        value={slide.photo.y}
                        min={0}
                        max={100}
                        unit="%"
                        onChange={(y) => photoChange({ y })}
                        begin={begin}
                        end={end}
                      />
                      <Range
                        label="확대"
                        value={slide.photo.zoom}
                        min={1}
                        max={4}
                        step={0.05}
                        unit="×"
                        onChange={(zoom) => photoChange({ zoom })}
                        begin={begin}
                        end={end}
                      />
                      <div className="layer-tools photo-flip-tools"><span>반전</span>
                        <button className="icon-button" aria-label="가로 반전" title="가로 반전" aria-pressed={!!slide.photo.flipX} onClick={() => photoChange({flipX: !slide.photo.flipX})}><FlipHorizontal2 size={15}/></button>
                        <button className="icon-button" aria-label="세로 반전" title="세로 반전" aria-pressed={!!slide.photo.flipY} onClick={() => photoChange({flipY: !slide.photo.flipY})}><FlipVertical2 size={15}/></button>
                      </div>
                      <button
                        className="button secondary full"
                        onClick={() => photoChange({ assetId: null })}
                      >
                        사진 제거
                      </button>
                    </>
                  ) : (
                    <p className="empty-note">
                      미디어 서랍에서 사진을 적용하면 크롭을 조정할 수 있습니다.
                    </p>
                  )}
                </Section>
                <Section title="텍스트 콘텐츠">
                  {(["subtitle", "title", "body", "keyword"] as Field[]).map(
                    (f) => (
                      <label className="text-edit-row" key={f}>
                        <span>
                          {
                            {
                              title: "제목",
                              subtitle: "소제목",
                              body: "본문",
                              keyword: "키워드",
                            }[f]
                          }
                        </span>
                        <textarea
                          rows={f === "body" ? 3 : 1}
                          value={slide.content[f]}
                          onFocus={begin}
                          onBlur={end}
                          onChange={(e) =>
                            mutate((d) =>
                              cmd.updateSlideContent(d, slide.id, {
                                [f]: e.target.value,
                              }),
                            )
                          }
                        />
                      </label>
                    ),
                  )}
                  {selection?.kind === "field" && (
                    <button
                      className="button secondary full"
                      onClick={() =>
                        mutate((d) =>
                          cmd.setElementOffset(d, slide.id, selection.id, {
                            x: 0,
                            y: 0,
                          }),
                        )
                      }
                    >
                      선택 텍스트 위치 초기화
                    </button>
                  )}
                </Section>
                </>}
              </>
            )}
          </div>
        </aside>
      </div>
      <nav className="mobile-navigation" aria-label="모바일 편집 도구" inert={!!(modal||cutoutTarget||effectTarget)}>
        {([
          ["canvas", "캔버스", Maximize],
          ["slides", "슬라이드", Grid2X2],
          ["layers", "레이어", Layers],
          ["media", "에셋", ImageIcon],
          ["properties", "속성", Settings2],
        ] as const).map(([pane, label, Icon]) => (
          <button key={pane} aria-pressed={mobilePane === pane} onClick={() => mobileNavigate(pane)}>
            <Icon size={20}/><span>{label}</span>
          </button>
        ))}
      </nav>
      {cutoutTarget&&<ImageEditStudio source={cutoutTarget.source} initialTab={cutoutTarget.initialTab} canReplace={!!cutoutTarget.replace} canTrimPair={cutoutTarget.canTrimPair} onClose={closeImageEditor} onApplyOriginal={saveStudioOriginal} onApplyCutout={addCutout} onApplyPair={addCutoutPair}/>}
      {exportFile && <Modal title="파일 준비 완료" onClose={() => setExportFile(null)}>
        <div className="export-result-info"><strong>{exportFile.name}</strong><span>{exportFile.count}장 · {exportFile.width} × {exportFile.height} px · {(exportFile.blob.size/1048576).toFixed(2)} MB</span></div>
        {exportFile.name.endsWith(".png") && <div className="export-preview-surface"><img className="export-preview" src={exportFile.url} alt="내보낸 슬라이드 미리보기" /></div>}
        <div className="export-buttons">
          <a className="button primary full" href={exportFile.url} download={exportFile.name}><Download size={18}/> {exportFile.name} 저장</a>
          {typeof navigator.share === "function" && <button className="button secondary full" onClick={shareExport}><Share2 size={18}/> 공유 / 사진 또는 파일에 저장</button>}
        </div>
      </Modal>}
      {modal === "ai" && <Modal title="AI 명령" onClose={closeModal} wide>
        <AiCommandPanel bridge={mcpBridge} initialTab={aiStartTab}
          repair={async pages=>{const p=aiPreviewRef.current;if(!p||p.base!==draftRef.current)throw Error("초안이 변경되었습니다. 다시 검증하세요.");const {safeTextRepairs}=await import("./lib/reviewRepairs");const fixed=safeTextRepairs(p.plan.next,pages);if(!fixed.summaries.length)throw Error("다른 요소를 가리지 않고 자동으로 늘릴 수 있는 텍스트 박스가 없습니다. JSON 명령을 수정하세요.");p.plan={...p.plan,next:fixed.next,summaries:[...p.plan.summaries,...fixed.summaries]};return summarizeAi(p);}}
          preview={raw=>{const prepared=prepareAiPlan(raw);aiPreviewRef.current=prepared;return summarizeAi(prepared);}}
          apply={async()=>{const prepared=aiPreviewRef.current;if(!prepared)throw Error("먼저 명령을 검증하세요.");await commitAiPlan(prepared);aiPreviewRef.current=null;}}
          getState={()=>JSON.stringify({...editorState(draft,revisionRef.current,catalogRef.current,selectedId),assets:searchAssets(catalogRef.current,"",draft.media)},null,2)}
          review={async(usePlan,signal,progress)=>{
            const prepared=usePlan?aiPreviewRef.current:null;
            if(usePlan&&(!prepared||prepared.base!==draftRef.current))throw Error("다시 명령을 검증하세요.");
            const d=prepared?.plan.next??draftRef.current!;const base=prepared?.base;
            const ids=d.slides.map(s=>s.id);
            const loaded:Record<string,string>={};
            try{
              for(const id of prepared?.plan.assetIds??[]){if(urlsRef.current[id])continue;const blob=await db.getBlob(id)??await db.getAssetBlob(id);if(blob)loaded[id]=URL.createObjectURL(blob);}
              const {reviewDraft}=await import("./lib/aiReview");
              return await reviewDraft(d,{...urlsRef.current,...loaded},ids,signal,progress);
            }finally{Object.values(loaded).forEach(u=>URL.revokeObjectURL(u));}
          }}
          copyState={async()=>{const d=draftRef.current;if(!d)throw Error("초안 없음");await navigator.clipboard.writeText(JSON.stringify({...editorState(d,revisionRef.current,catalogRef.current,selectedId),assets:searchAssets(catalogRef.current,"",d.media)},null,2));}}
          copyGuide={async()=>{await navigator.clipboard.writeText("Carousel Studio에 적용할 JSON 편집 명령으로 응답하세요. 현재 초안 정보가 제공되면 expectedDraftId, expectedRevision을 포함하세요.\n"+AI_COMMAND_GUIDE+"\n예제:\n"+AI_PLAN_EXAMPLE);}}
        />
      </Modal>}
      {modal==="script"&&<Modal title="캐러셀 원고 편집" onClose={closeModal} wide><ScriptWorkspace draft={draft} urls={urls} onApply={next=>{mutate(()=>next);closeModal();toast("원고를 적용했습니다.");}} onNew={next=>{closeModal();void switchDraft(next);}} onClose={closeModal}/></Modal>}
      {modal==="batch"&&<Modal title="슬라이드 일괄 편집" onClose={closeModal} wide><BatchStyle draft={draft} urls={urls} initialIds={[slide.id]} onApply={next=>{mutate(()=>next);closeModal();toast("선택한 슬라이드에 적용했습니다.");}} onClose={closeModal}/></Modal>}
      {modal==="save-template"&&<Modal title="내 디자인 프리셋 저장" onClose={closeModal}><p className="modal-desc">현재 디자인을 편집 가능한 개인 프리셋으로 보관합니다.</p><label className="personal-template-name">프리셋 이름<input value={personalName} onChange={e=>setPersonalName(e.target.value)} autoFocus/></label><div className="script-apply-modes"><label><input type="radio" checked={personalScope==="all"} onChange={()=>setPersonalScope("all")}/>전체 슬라이드</label><label><input type="radio" checked={personalScope==="current"} onChange={()=>setPersonalScope("current")}/>현재 슬라이드</label></div><div className="modal-actions"><button className="button secondary" onClick={closeModal}>취소</button><button className="button primary" disabled={!personalName.trim()||!!busy} onClick={async()=>{setBusy("프리셋 저장 중…");try{await savePersonalTemplate(draft,personalName,personalScope==="current"?[slide.id]:undefined);setTemplateRevision(v=>v+1);closeModal();toast("내 디자인에 저장했습니다.");}catch(e){toast("프리셋 저장 실패: "+(e instanceof Error?e.message:""));}finally{setBusy("");}}}>저장</button></div></Modal>}
      {modal === "cloud" && <Modal title="개인 에셋 동기화" onClose={closeModal}>
        <PrivateCloudPanel ready={privateCloudReady} busy={!!busy} onConnect={connectPrivateCloud} onArchive={connectPrivateArchive} onTemplates={()=>openTemplateGallery("penpot")}/>
      </Modal>}
      {modal === "composition" && <Modal title="구도 검토" onClose={closeModal}><CompositionReview draft={draft} index={index} urls={urls} onNavigate={id=>{selectSlide(id);closeModal();}}/></Modal>}
      {modal === "templates" && (
        <Modal title="캐러셀 템플릿" onClose={closeModal} wide>
          <TemplateLibrary initialTab={templateStartTab} initialTheme={templateStartRef} initialMode={templateStartMode} onApply={applyGalleryPages} onBlank={()=>{setModal(null);createSlide();}} revision={templateRevision} onImport={files=>registerAssets(files,"append")}/>

        </Modal>
      )}
      {modal === "drafts" && (
        <Modal title="내 초안" onClose={closeModal} wide>
          <p className="modal-desc">이 브라우저에 저장된 초안을 관리합니다.</p>
          <button
            className="button primary full"
            onClick={() => void switchDraft(newDraft())}
          >
            <Plus size={17} /> 새 초안 만들기
          </button>
          <button className="button secondary full template-open" onClick={()=>openTemplateGallery("all")}><LayoutTemplate size={17}/> 템플릿에서 시작</button>
          <div className="draft-list">
            {draftList.map((d) => (
              <div key={d.id} className="draft-row">
                <button
                  className="draft-open"
                  onClick={() => void switchDraft(d)}
                >
                  <div className="draft-icon">
                    <FileText size={20} />
                  </div>
                  <div>
                    <strong>{d.name}</strong>
                    <small>
                      {d.slides.length}장 ·{" "}
                      {new Date(d.updatedAt).toLocaleString("ko-KR")}
                      {d.id === draft.id ? " · 편집 중" : ""}
                    </small>
                  </div>
                </button>
                <IconButton
                  title="이름 변경"
                  onClick={() => void manageDraft("rename", d)}
                >
                  <Pencil size={16} />
                </IconButton>
                <IconButton
                  title="초안 복제"
                  onClick={() => void manageDraft("duplicate", d)}
                >
                  <Copy size={16} />
                </IconButton>
                <IconButton
                  title="초안 삭제"
                  onClick={() => void manageDraft("delete", d)}
                >
                  <Trash2 size={16} />
                </IconButton>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {modal === "export" && (
        <Modal title="슬라이드 내보내기" onClose={closeModal}>
          <p className="modal-desc">
            안전 가이드 및 편집 핸들은 출력되지 않습니다.
          </p>
          <div className="export-options">
            {([1, 2] as const).map((n) => (
              <button
                key={n}
                className={
                  "export-option" + (exportScale === n ? " chosen" : "")
                }
                aria-pressed={exportScale===n}
                onClick={() => setExportScale(n)}
              >
                <span className="radio-dot" />
                <div>
                  <strong>
                    {n}× {n === 1 ? "기본 해상도" : "고해상도"}
                  </strong>
                  <span>
                    {1080 * n} × {draft.height * n} px
                  </span>
                </div>
              </button>
            ))}
          </div>
          <div className="section-heading"><strong>내보낼 페이지</strong><div><button className="text-button" onClick={()=>setExportRange("")}>전체 선택</button> <button className="text-button" onClick={()=>setExportRange(String(index+1))}>현재 페이지</button></div></div>
          <div className="export-thumb-grid">{draft.slides.map((s,i)=>{const indices=parseExportRange(exportRange,draft.slides.length).indices,checked=indices.includes(i);return <button key={s.id} aria-label={"내보내기 "+(i+1)+"번 슬라이드"} aria-pressed={checked} disabled={checked&&indices.length===1} className={"batch-slide "+(checked?"chosen":"")} onClick={()=>{const next=checked?indices.filter(n=>n!==i):[...indices,i].sort((a,b)=>a-b);setExportRange(next.length===draft.slides.length?"":next.map(n=>n+1).join(","));}}><SlideThumb slide={s} height={draft.height} urls={urls} width={48} selected={checked}/><span>{i+1} {checked?"✓":""}</span></button>;})}</div>
          <label className="export-range-label"><span>ZIP 슬라이드 범위</span><input aria-label="내보낼 슬라이드 범위" value={exportRange} placeholder={"전체 1-"+draft.slides.length+" (예: 1, 3-5)"} onChange={e=>setExportRange(e.target.value)} aria-invalid={!!parseExportRange(exportRange,draft.slides.length).error}/></label>
          {parseExportRange(exportRange,draft.slides.length).error?<p className="export-range-error" role="alert">{parseExportRange(exportRange,draft.slides.length).error}</p>:<p className="export-range-note">{parseExportRange(exportRange,draft.slides.length).indices.length}장 · 원래 슬라이드 번호로 저장</p>}
          <label className="export-preview-toggle"><input type="checkbox" checked={previewBeforeSave} onChange={e=>setPreviewBeforeSave(e.target.checked)}/> 다운로드 전 파일 확인</label>
          <div className="export-buttons">
            <button
              className="button secondary full"
              onClick={() => void runExport(false)}
            >
              <FileImage size={18} /> {fileName(index)} 다운로드
            </button>
            <button
              className="button primary full"
              disabled={!!parseExportRange(exportRange,draft.slides.length).error}
              onClick={() => void runExport(true)}
            >
              <Download size={18} /> {exportRange.trim()?"선택 "+parseExportRange(exportRange,draft.slides.length).indices.length:"전체 "+draft.slides.length}장 ZIP 다운로드
            </button>
          </div>
        </Modal>
      )}
      {busy && (
        <div className="busy-overlay">
          <div>
            <LoaderCircle className="spin" size={26} />
            <strong>{busy}</strong>
            {exportProgress?<><p role="status">{exportProgress.cancelling?"현재 렌더링 종료 후 취소합니다.":exportProgress.current?exportProgress.current+"번 슬라이드 렌더링 · "+exportProgress.done+" / "+exportProgress.total+"장 완료":"파일 압축 중 · "+exportProgress.total+"장 완료"}</p><progress className="export-progress" max={exportProgress.total} value={exportProgress.done} aria-label="내보내기 진행률"/><button className="button secondary full" disabled={exportProgress.cancelling} onClick={cancelExport}>{exportProgress.cancelling?"취소 중…":"취소"}</button></>:<p>{busy.includes("프리셋")?"편집 가능한 슬라이드를 준비하고 있습니다.":"잠시만 기다려 주세요."}</p>}
          </div>
        </div>
      )}
      {message && (
        <div className="toast" role="status">
          {message}
          <IconButton title="알림 닫기" onClick={() => setMessage("")}>
            <X size={15} />
          </IconButton>
        </div>
      )}
    </div></DocumentColors.Provider>
  );
}
