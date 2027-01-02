import {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
  type ChangeEvent,
  type DragEvent,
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
  FontFamily,
  FloatingElement, AlignTarget, TextRange, TextMarkPatch,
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
import { defaultThemeRef, themeName, type GalleryTheme, type ApplyMode } from "./lib/templateCatalog";
import { makePresetDraft, type PresetId } from "./lib/carouselPresets";
import { opinionPhoto, hasOpinionSlots } from "./lib/opinionLayout";
import PrivateCloudPanel from "./components/PrivateCloudPanel";
import { downloadPrivatePack, unpackPrivateRepositoryArchive, localPrivatePackReady, PRIVATE_PACK_INFO } from "./lib/privateCloud";
import { loadPenpotTemplate, importPenpotTemplates } from "./lib/penpotTemplates";
import TextInspector from "./components/TextInspector";
import CutoutStudio, { type CutoutSource } from "./components/CutoutStudio";
import RichTextInspector from "./components/RichTextInspector";
import { resolvedFieldStyle, fieldNames, fontInfo, fontOptions } from "./lib/textStyle";
import ShapeInspector from "./components/ShapeInspector";
import { shapeNames } from "./lib/shapeGeometry";
import {
  ASSET_DRAG_TYPE,
  expandFiles,
  prepareAsset,
  prepareBundledAssets,
  clipboardImages,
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
type CutoutTarget = {draftId:string;slideId:string;slideNumber:number;source?:CutoutSource};
type RightTab = "design" | "edit";
type ExportFile = { blob: Blob; name: string; url: string };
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
    [modal, setModal] = useState<"script" | "drafts" | "export" | "ai" | "templates" | "cloud" | "composition" | null>(()=>new URLSearchParams(window.location.search).get("connect")==="1" ? "cloud" : null),
    [script, setScript] = useState(""),
    [draftList, setDraftList] = useState<Draft[]>([]),
    [exportScale, setExportScale] = useState<1 | 2>(1),
    [exportFile, setExportFile] = useState<ExportFile | null>(null),
    [busy, setBusy] = useState(""),
    [dragOver, setDragOver] = useState(false),
    [scale, setScale] = useState(0.4),
    [zoom, setZoom] = useState(100);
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
    layerInput = useRef<HTMLInputElement>(null),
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
  useEffect(() => {
    if (!viewport.current || !draft) return;
    const element = viewport.current;
    const resize = () => {
      const computed = getComputedStyle(element);
      const mobile = matchMedia("(max-width: 950px)").matches;
      const w = element.clientWidth - (mobile ? parseFloat(computed.paddingLeft) + parseFloat(computed.paddingRight) : 48),
        h = element.clientHeight - (mobile ? parseFloat(computed.paddingTop) + parseFloat(computed.paddingBottom) : 42);
      setScale(
        Math.max(0.08, Math.min(w / 1080, h / draft.height) * (zoom / 100)),
      );
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(element);
    return () => ro.disconnect();
  }, [draft?.height, zoom, !!draft]);
  function selectSlide(id: string) {
    end();
    setSelectedId(id);
    setSelection(null);
    setRichSelection(null);
    setRightTab("design");
  }
  const selectElement = useCallback((s: Selection, panel?: RightTab) => {
    setRichSelection(previous => previous && s && s.kind !== "photo" && s.kind === previous.kind && s.id === previous.id ? previous : null);
    setSelection(s);
    if(s) setRightTab(panel??"edit");
    else setRightTab(prev=>prev==="edit"?"design":prev);
  }, []);
  useEffect(()=>{if(inspectorScroll.current)inspectorScroll.current.scrollTop=0;},[rightTab,selection?.kind,selection?.kind==="layer"||selection?.kind==="field"?selection.id:undefined]);
  const draftId = draft?.id, activeSlideId = slide?.id;
  const rememberTextRange = useCallback((target: { kind: "field" | "layer"; id: string }, range: TextRange) => {
    if (!draftId || !activeSlideId) return;
    setRichSelection(prev => prev?.draftId === draftId && prev.slideId === activeSlideId &&
      prev.kind === target.kind && prev.id === target.id && sameJson(prev.range, range)
      ? prev : { draftId, slideId: activeSlideId, ...target, range });
  }, [draftId, activeSlideId]);
  const canvasHandlers = useMemo<CanvasHandlers | undefined>(() => {
    if (!activeSlideId || !draftId) return undefined;
    // An in-flight gesture must never write into another draft after switching.
    const edit = (fn: Change) => {
      if (draftRef.current?.id === draftId) mutate(fn);
    };
    return {
      select: selectElement, begin, end,
      field: (field, text) => edit(d => cmd.updateSlideContent(d, activeSlideId, { [field]: text })),
      offset: (field, point) => edit(d => cmd.setElementOffset(d, activeSlideId, field, point)),
      layer: (id, patch) => edit(d => cmd.updateFloatingElement(d, activeSlideId, id, patch)),
      textRange: rememberTextRange,
      fitResult: (id, size, overflow) => setFitResult(prev => prev?.id === id && prev.size === size && prev.overflow === overflow ? prev : {id, size, overflow}),
      textLayer: (id, text) => edit(d => cmd.updateTextLayer(d, activeSlideId, id, text)),
      photo: (x, y) => edit(d => cmd.updatePhoto(d, activeSlideId, { x, y })),
      replacePhotoFrame:id=>{
        frameTarget.current={draftId,slideId:activeSlideId,layerId:id};
        frameInput.current?.click();
      },
    };
  }, [draftId, activeSlideId, mutate, selectElement, begin, end, rememberTextRange]);
  function currentTextRange(kind: "field" | "layer", id: string) {
    return richSelection?.draftId === draft?.id && richSelection?.slideId === slide?.id &&
      richSelection?.kind === kind && richSelection.id === id ? richSelection.range : null;
  }
  function applyRichFormat(kind: "field" | "layer", id: string, text: string, patch: TextMarkPatch) {
    const range = currentTextRange(kind, id);
    if (!slide || !range || range.text !== text || range.end <= range.start) return;
    end();
    mutate(d => kind === "field" ? cmd.formatFieldText(d,slide.id,id as Field,range.start,range.end,patch) :
      cmd.formatTextLayer(d,slide.id,id,range.start,range.end,patch));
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
  ) {
    const current = draftRef.current,
      slideId = slide?.id;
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
        selectElement({ kind: "layer", id: placements.at(-1)!.id });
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
  async function placeLibraryAsset(asset: AssetMeta, at?: Point) {
    const current = draftRef.current,
      slideId = slide?.id;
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
        selectElement({kind:"layer",id:opinion.id});return;
      }
      const id = uid();
      mutate((d) => cmd.placeAsset(d, slideId, asset, id, at));
      selectElement({ kind: "layer", id });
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
  function getDropPoint(e: DragEvent): Point | undefined {
    const element = viewport.current?.querySelector(
      ".interactive.slide-canvas",
    );
    if (!element) return;
    const box = element.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1080, (e.clientX - box.left) / scale)),
      y: Math.max(
        0,
        Math.min(
          draftRef.current?.height ?? 1350,
          (e.clientY - box.top) / scale,
        ),
      ),
    };
  }
  async function dropOnCanvas(e: DragEvent) {
    const id = e.dataTransfer.getData(ASSET_DRAG_TYPE),
      asset = catalogRef.current.assets.find((a) => a.id === id && a.visible);
    if (!asset && !e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    setCanvasOver(false);
    const at = getDropPoint(e);
    if (asset) {
      await placeLibraryAsset(asset, at);
      return;
    }
    try {
      const files = await readDrop(e.dataTransfer);
      const current=draftRef.current,opinion=slide?.opinionLayout?opinionPhoto(slide):undefined;
      if(current&&slide&&at&&opinion&&!opinion.locked&&!opinion.hidden&&files.length===1&&
        /\.(png|webp|jpe?g|avif|heic|heif)$/i.test(files[0].name)&&
        at.x>=opinion.x&&at.x<=opinion.x+opinion.width&&at.y>=opinion.y&&at.y<=opinion.y+opinion.height){
        await replaceLayerPhoto(files[0],{draftId:current.id,slideId:slide.id,layerId:opinion.id});return;
      }
      if (files.some((f) => /\.zip$/i.test(f.name)))
        await registerAssets(files, "append");
      else await registerAssets(files, "append", true, at);
    } catch {
      toast("파일을 읽지 못했습니다.");
    }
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
          width: size.width,
          height: size.height,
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
      selectElement({kind:"layer",id:target.layerId});
      toast("이미지를 교체했습니다.");
    }catch(e){console.error(e);toast("이미지 교체에 실패했습니다.");}
  }
  function applyMedia(m: Media) {
    if (!slide) return;
    const opinion=opinionPhoto(slide);
    if(slide.opinionLayout&&opinion){
      if(opinion.locked||opinion.hidden){toast("사진 레이어 잠금 또는 숨김을 해제하세요.");return;}
      mutate(d=>cmd.replaceImageLayer(d,slide.id,opinion.id,m));
      selectElement({kind:"layer",id:opinion.id});
      return;
    }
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
  const selectedLayer =
    selection?.kind === "layer"
      ? layers.find((l) => l.id === selection.id)
      : undefined;
  function openCutout(media?:Media) {
    if(!draft||!slide)return;
    const selectedMedia=media??(selectedLayer&&isImageLayer(selectedLayer)
      ?draft.media.find(m=>m.id===selectedLayer.assetId)
      :selection?.kind==="photo"?draft.media.find(m=>m.id===slide.photo.assetId):undefined);
    const url=selectedMedia?urls[selectedMedia.id]:undefined;
    end();setCutoutTarget({draftId:draft.id,slideId:slide.id,slideNumber:index+1,source:selectedMedia&&url?{url,name:selectedMedia.name}:undefined});
  }
  async function addCutout(file:File) {
    const target=cutoutTarget;
    if(!target)throw Error("누끼 작업 화면을 다시 열어 주세요.");
    const current=draftRef.current;
    if(!current||current.id!==target.draftId||!current.slides.some(s=>s.id===target.slideId))throw Error("원래 슬라이드가 변경되었습니다.");
    const {imageDimensions}=await import("./lib/imageDimensions");
    const size=await imageDimensions(file),media:Media={id:uid(),name:file.name,type:"image/png",...size};
    await db.saveBlob(media.id,file);
    if(draftRef.current?.id!==target.draftId||!draftRef.current.slides.some(s=>s.id===target.slideId))throw Error("원래 슬라이드가 변경되었습니다.");
    const layerId=uid(),ratio=Math.min(560/media.width,700/media.height,1),w=Math.max(20,Math.round(media.width*ratio)),h=Math.max(20,Math.round(media.height*ratio));
    changeUrls({...urlsRef.current,[media.id]:URL.createObjectURL(file)});
    end();
    mutate(d=>cmd.addFloatingElement(cmd.addMedia(d,[media]),target.slideId,{
      kind:"image",id:layerId,assetId:media.id,name:"누끼 · "+file.name.replace(/\.png$/i,""),
      x:Math.round((1080-w)/2),y:Math.round((d.height-h)/2),width:w,height:h,rotation:0,opacity:1,lockAspect:true,crop:{x:50,y:50,zoom:1,fit:"contain"}
    }));
    setSelectedId(target.slideId);setCutoutTarget(null);selectElement({kind:"layer",id:layerId});setMobilePane("properties");toast("누끼 이미지를 새 레이어로 추가했습니다.");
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
      if (isImageLayer(copied.layer) && copied.layer.assetId && !urlsRef.current[copied.layer.assetId]) {
        const id = copied.layer.assetId;
        const blob = await db.getBlob(id) ?? await db.getAssetBlob(id);
        if (!blob) throw Error("원본 이미지 없음");
        if (draftRef.current?.id !== current.id) return;
        changeUrls({ ...urlsRef.current, [id]: URL.createObjectURL(blob) });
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
      if (modal || cutoutTarget || busy || isEditing(e.target) || window.getSelection()?.toString()) return;
      if (selectedLayer) copySelectedLayer(e);
    };
    const paste = (e: ClipboardEvent) => {
      if (modal || cutoutTarget || busy || !slide || isEditing(e.target)) return;
      const files = clipboardImages(e.clipboardData);
      if (files.length) {
        e.preventDefault(); e.stopPropagation();
        (document.activeElement as HTMLElement)?.blur();
        void registerAssets(files, "append", true);
        return;
      }
      if (copiedLayer.current && e.clipboardData?.getData("text/plain") === copiedLayer.current.token) {
        e.preventDefault(); e.stopPropagation(); void pasteCopiedLayer();
      }
    };
    window.addEventListener("copy", copy);
    window.addEventListener("paste", paste, true);
    return () => { window.removeEventListener("copy", copy); window.removeEventListener("paste", paste, true); };
  }, [draft, slide?.id, selectedLayer, modal, busy, cutoutTarget]);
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
  }, [draft, slide, selection, modal, busy, selectedLayer, cutoutTarget]);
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
  function openTemplateGallery(source:"all"|TemplateRef["source"]="all",resume=false) {
    const ref=resume?defaultThemeRef(draftRef.current??undefined):undefined;
    setTemplateStartTab(ref?.source??source);
    setTemplateStartRef(ref);
    setTemplateStartMode(resume?"insert":"new");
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
  async function runExport(all: boolean) {
    if (!draft || !slide) return;
    setModal(null);
    setExportFile(null);
    setBusy(all ? "슬라이드 1 / " + draft.slides.length : "PNG 생성 중");
    try {
      const { captureSlide, download, makeExportZip } = await import("./lib/export");
      const result = all
        ? await makeExportZip(draft, urls, exportScale, n => setBusy("슬라이드 " + n + " / " + draft.slides.length))
        : { blob: await captureSlide(slide, draft.height, urls, exportScale), name: fileName(index) };
      // Safari needs a fresh user gesture for reliable downloads and native sharing.
      if (isAppleTouch() || matchMedia("(max-width: 950px) and (pointer: coarse)").matches) {
        setExportFile({ ...result, url: URL.createObjectURL(result.blob) });
      } else {
        download(result.blob, result.name);
        toast("내보내기가 완료되었습니다.");
      }
    } catch (e) {
      console.error(e);
      toast("내보내기 실패: " + (e instanceof Error ? e.message : "다시 시도해 주세요."));
    } finally {
      setBusy("");
    }
  }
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
    const changed=plan.next.slides.filter(s=>old.get(s.id)!==JSON.stringify(s)).length+base.slides.filter(s=>!plan.next.slides.some(n=>n.id===s.id)).length;
    return {commands:plan.summaries,before:base.slides.length,after:plan.next.slides.length,changed};
  }
  async function commitAiPlan(prepared:{base:Draft;plan:PlanPreview}, guard=()=>true) {
    const {base,plan}=prepared;
    if(draftRef.current!==base)throw Error("검증 후 초안이 변경되었습니다. 다시 검증하세요.");
    if(!guard())throw Error("MCP 편집 권한이 해제되었습니다.");
    if(busy||cutoutTarget||(importing.current&&plan.assetIds.length))throw Error("다른 작업이 진행 중입니다. 완료 후 다시 시도하세요.");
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
  async function handleMcpJob(job:BridgeJob,canWrite:()=>boolean) {
    const base=draftRef.current;
    if(!base)throw Error("열린 초안이 없습니다.");
    if(job.action==="state")return {ok:true,...editorState(base,revisionRef.current,catalogRef.current,selectedId)};
    if(job.action==="assets"){
      if(typeof job.args.query!=="string")throw Error("검색어는 문자열이어야 합니다.");
      return {ok:true,assets:searchAssets(catalogRef.current,job.args.query)};
    }
    if(job.action==="preview"){
      const p=prepareAiPlan(job.args.plan,true);
      return {ok:true,preview:summarizeAi(p),draftId:base.id,revision:revisionRef.current};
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
  const fieldElement=selection?.kind==="field"?viewport.current?.querySelector<HTMLElement>(`.interactive.slide-canvas .flow-field[data-element="${selection.id}"]`):undefined;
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
  return (
    <div className="app-shell studio-workspace">
      <header className="topbar" inert={!!cutoutTarget}>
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
        <button className="button secondary ai-top-button" onClick={()=>{aiPreviewRef.current=null;setModal("ai");}} title="AI 편집 명령 및 MCP 연결">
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
          onClick={() => setModal("export")}
        >
          <Download size={17} /> 내보내기 <ChevronDown size={14} />
        </button>
        </div>
      </header>
      <div className={`editor-grid mobile-pane-${mobilePane}`} inert={!!cutoutTarget}>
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
              <div className="template-entry">
                {defaultThemeRef(draft)&&<div className="active-theme-card"><LayoutTemplate size={16}/><span><small>현재 템플릿</small><strong>{themeName(defaultThemeRef(draft))??draft.name}</strong></span><button type="button" className="text-button" onClick={()=>openTemplateGallery("all")}>변경</button></div>}
                <button className="button secondary full" onClick={()=>openTemplateGallery("all",!!defaultThemeRef(draft))}><LayoutTemplate size={17}/> {defaultThemeRef(draft)?"템플릿 페이지 보기":"템플릿 선택"}</button>
              </div>
              <div className="slide-list">
                {draft.slides.map((s, i) => (
                  <div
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
                    <SlideThumb slide={s} height={draft.height} urls={urls} selected={s.id === slide.id} width={54} />
                    <div className="slide-info">
                      <strong>{layoutNames[s.layout]}</strong>
                      <span>
                        {(s.layout === "freeform" ? (s.floating.filter(l=>l.kind==="text"&&!l.hidden).sort((a,b)=>(b.kind==="text"?b.textStyle.fontSize:0)-(a.kind==="text"?a.textStyle.fontSize:0))[0] as import("./types/schema").TextLayer | undefined)?.text : s.content.title)?.replace(/\n/g, " ") || "제목 없음"}
                      </span>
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
              <section className="left-layers" aria-label="레이어 패널">
              <div className="navigator-section-head">
                <h2>레이어 <span>{layers.length}</span></h2>
                <div className="nav-head-actions">
                  <IconButton title="텍스트 레이어 추가" onClick={addFreeText}><Type size={16}/></IconButton>
                  <IconButton title="사진 프레임 추가" onClick={addPhotoFrame}><ImageIcon size={16}/></IconButton>
                  <IconButton title="이미지 레이어 추가" onClick={()=>layerInput.current?.click()}><Plus size={18}/></IconButton>
                </div>
              </div>
              <div className="active-layer-slide"><Layers size={14}/><span>슬라이드 {String(index+1).padStart(2,"0")}</span><span className="active-layer-layout">{layoutNames[slide.layout]}</span></div>
              <div className="layer-scroll">
                                  {layers.length === 0 ? (
                    <p className="empty-note">
                      아직 자유 레이어가 없습니다.
                    </p>
                  ) : (
                    <>
                    <div className="layer-stack-label"><span>맨 앞</span><span>드래그하여 순서 변경</span></div>
                    <div className="layer-list">
                      {[...layers].reverse().map((l) => (
                        <div key={l.id} className={"layer-row-wrap" + (selectedLayer?.id === l.id ? " current" : "") + (l.hidden ? " is-hidden" : "") +(layerDragOver===l.id?" layer-drag-over":"")}
                          onDragOver={e=>{if(draggedLayer.current&&draggedLayer.current!==l.id){e.preventDefault();e.dataTransfer.dropEffect="move";setLayerDragOver(l.id);}}}
                          onDragLeave={()=>setLayerDragOver(prev=>prev===l.id?null:prev)}
                          onDrop={e=>{if(draggedLayer.current){e.preventDefault();moveLayerTo(draggedLayer.current,layers.findIndex(x=>x.id===l.id));draggedLayer.current=null;setLayerDragOver(null);}}}>
                          <span className={"layer-drag-handle"+(l.locked||l.hidden?" disabled":"")} title="드래그하여 레이어 순서 변경" draggable={!l.locked&&!l.hidden}
                            onDragStart={e=>{draggedLayer.current=l.id;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",l.id);}}
                            onDragEnd={()=>{draggedLayer.current=null;setLayerDragOver(null);}}><GripVertical size={16}/></span>
                          <button className="layer-row" title={layerLabel(l, draft)} onClick={() => selectElement({kind:"layer",id:l.id})} aria-pressed={selectedLayer?.id===l.id}>
                            {l.kind === "shape" ? <span className="shape-mini"><Shapes size={18}/></span> :
                              l.kind === "text" ? <span className="shape-mini"><Type size={18}/></span> :
                              urls[l.assetId] ? <img src={urls[l.assetId]} alt=""/> : <span className="shape-mini"><ImageIcon size={18}/></span>}
                            <span>{layerLabel(l, draft)}</span>
                          </button>
                          <IconButton title={(l.hidden ? "레이어 표시: " : "레이어 숨기기: ") + layerLabel(l, draft)} active={!!l.hidden}
                            onClick={() => mutate(d => cmd.setLayerFlags(d, slide.id, l.id, {hidden:!l.hidden}))}>
                            {l.hidden ? <EyeOff size={15}/> : <Eye size={15}/>}
                          </IconButton>
                          <IconButton title={(l.locked ? "레이어 잠금 해제: " : "레이어 잠금: ") + layerLabel(l, draft)} active={!!l.locked}
                            onClick={() => mutate(d => cmd.setLayerFlags(d, slide.id, l.id, {locked:!l.locked}))}>
                            {l.locked ? <Lock size={15}/> : <Unlock size={15}/>}
                          </IconButton>
                        </div>
                      ))}
                    </div>
                    <div className="layer-stack-label layer-stack-bottom"><span>맨 뒤</span></div>
                    </>
                  )}
{slide.layout!=="freeform"&&<div className="base-layer-stack">
                    <div className="layer-stack-label"><span>기본 요소</span></div>
                    {(["subtitle","title","body","keyword"] as const).map(field=><button key={field} className={"base-layer-row"+(selection?.kind==="field"&&selection.id===field?" current":"")} aria-pressed={selection?.kind==="field"&&selection.id===field} onClick={()=>selectElement({kind:"field",id:field})}><Type size={15}/><span>{fieldNames[field]}</span></button>)}
                    {["split-top","split-bottom","split-left","split-right","full-bg"].includes(slide.layout)&&<button className={"base-layer-row"+(selection?.kind==="photo"?" current":"")} aria-pressed={selection?.kind==="photo"} onClick={()=>selectElement({kind:"photo"})}><ImageIcon size={15}/><span>사진 슬롯</span></button>}
                  </div>}
              </div>
              <div className="layer-panel-footer">
                <div className="layer-panel-actions">
                  <IconButton title="레이어 복사" disabled={!selectedLayer} onClick={()=>copySelectedLayer()}><Copy size={16}/></IconButton>
                  <IconButton title="레이어 붙여넣기" disabled={!hasCopiedLayer} onClick={()=>void pasteCopiedLayer()}><Clipboard size={16}/></IconButton>
                  <IconButton title="미디어에서 추가" onClick={()=>openLeft("media")}><ImageIcon size={16}/></IconButton>
                  <IconButton title="누끼 작업실 열기" onClick={()=>openCutout()}><Scissors size={16}/></IconButton>
                  <IconButton title="선택 레이어 편집" disabled={!selection} onClick={()=>{setRightTab("edit");setMobilePane("properties");}}><PanelRight size={16}/></IconButton>
                </div>
                {selectedLayer&&<div className="mobile-layer-order">{layerOrderControls(selectedLayer)}</div>}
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
          <input ref={frameInput} type="file" hidden aria-label="프레임에 사진 넣기"
            accept="image/png,image/webp,image/jpeg,image/avif,image/heic,image/heif"
            onChange={e=>{const file=e.target.files?.[0],target=frameTarget.current;e.target.value="";frameTarget.current=null;if(file&&target)void replaceLayerPhoto(file,target);}}/>
          <input
            ref={layerInput}
            type="file"
            accept=".png,.webp,.jpg,.jpeg,.svg"
            multiple
            hidden
            onChange={(e) => {
              void registerAssets(
                Array.from(e.target.files ?? []),
                "append",
                true,
              );
              e.target.value = "";
            }}
          />
        </aside>
        <main className="workspace">
          <div className="workspace-toolbar">
            <div className="ratio-group">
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
              <IconButton title="자유 텍스트 추가" onClick={addFreeText}><Type size={19}/></IconButton>
              <IconButton title="도형 추가" onClick={() => { openLeft("media"); setMediaTab("shapes"); }}><Shapes size={18}/></IconButton>
              <button type="button" className="button secondary cutout-entry" title="이미지 누끼 작업실" onClick={()=>openCutout()}><Scissors size={17}/><span>누끼</span></button>
              </div>
              <div className="workspace-tool-group" aria-label="페이지 도구">
              <IconButton title="템플릿 선택" onClick={()=>openTemplateGallery("all",!!defaultThemeRef(draft))}><LayoutTemplate size={19}/></IconButton>
              <IconButton title="구도 검토" onClick={()=>setModal("composition")}><ScanLine size={18}/></IconButton>
              </div>
              <div className="workspace-tool-group workspace-view-tools" aria-label="보기 도구">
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
              <IconButton title="화면에 맞춤" onClick={() => setZoom(100)}>
                <Maximize size={16} />
              </IconButton>
              </div>
            </div>
          </div>
          <div
            ref={viewport}
            className={
              "canvas-viewport" + (canvasOver ? " asset-drag-over" : "")
            }
            onDragOver={(e) => {
              if (
                e.dataTransfer.types.includes("Files") ||
                e.dataTransfer.types.includes(ASSET_DRAG_TYPE)
              ) {
                e.preventDefault();
                e.dataTransfer.dropEffect = "copy";
                setCanvasOver(true);
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node))
                setCanvasOver(false);
            }}
            onDrop={(e) => void dropOnCanvas(e)}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) selectElement(null);
            }}
          >
            <div
              className="canvas-frame"
              style={{ width: 1080 * scale, height: draft.height * scale }}
            >
              <div
                className="canvas-transform"
                style={{ transform: "scale(" + scale + ")" }}
              >
                <SlideCanvas
                  slide={slide}
                  height={draft.height}
                  urls={urls}
                  scale={scale}
                  interactive
                  guides={guides}
                  selection={selection}
                  handlers={canvasHandlers}
                />
              </div>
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
            <span className="canvas-hint">
              텍스트를 클릭하여 편집 · 핸들로 이동
            </span>
            <div className="zoom-control">
              <input
                aria-label="미리보기 확대"
                type="range"
                min="50"
                max="150"
                value={zoom}
                onChange={(e) => setZoom(+e.target.value)}
              />
              <span>{Math.round(scale * 100)}%</span>
            </div>
          </div>
        </main>
        <aside className="right-panel" aria-label="속성 패널">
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
            {rightTab==="edit"&&selectedLayer ? (
              <>
                <div className="selected-inspector-head">
                  <div className="selected-inspector-kind">{selectedLayer.kind==="text"?<Type size={17}/>:selectedLayer.kind==="shape"?<Shapes size={17}/>:<ImageIcon size={17}/>}</div>
                  <div><small>{selectedLayer.kind==="text"?"텍스트":selectedLayer.kind==="shape"?"도형":"이미지"} 편집</small>
                    <strong title={layerLabel(selectedLayer,draft)}>{layerLabel(selectedLayer,draft)}</strong></div>
                  <IconButton title="레이어 목록" onClick={()=>openLeft("layers")}><Layers size={17}/></IconButton>
                </div>
                {layerOrderControls(selectedLayer)}
                  <>
                    <details className="inspector-advanced" open={selectedLayer.locked||selectedLayer.hidden||undefined}>
                      <summary>레이어 설정 <span>잠금 · 숨김 · 비율 · 복제</span></summary>
                      <div className="layer-tools">
                        <button className="button secondary" onClick={duplicateSelectedLayer}><Copy size={15}/> 레이어 복제</button>
                        <button className="button secondary" aria-pressed={!!selectedLayer.locked} onClick={() => mutate(d => cmd.setLayerFlags(d, slide.id, selectedLayer.id, {locked:!selectedLayer.locked}))}>{selectedLayer.locked ? <Lock size={15}/> : <Unlock size={15}/>} {selectedLayer.locked ? "잠금 해제" : "잠금"}</button>
                        <button className="button secondary" aria-pressed={!!selectedLayer.hidden} onClick={() => mutate(d => cmd.setLayerFlags(d, slide.id, selectedLayer.id, {hidden:!selectedLayer.hidden}))}>{selectedLayer.hidden ? <EyeOff size={15}/> : <Eye size={15}/>} {selectedLayer.hidden ? "표시" : "숨기기"}</button>
                        <button className="button secondary" aria-pressed={!!selectedLayer.lockAspect} disabled={!!selectedLayer.locked || !!selectedLayer.hidden} onClick={() => mutate(d => cmd.setLayerFlags(d, slide.id, selectedLayer.id, {lockAspect:!selectedLayer.lockAspect}))}>{selectedLayer.lockAspect ? <Link2 size={15}/> : <Unlink2 size={15}/>} 비율 고정</button>
                      </div>
                      {(selectedLayer.locked || selectedLayer.hidden) && <p className="layer-control-note">잠금을 해제하거나 표시하면 편집할 수 있습니다.</p>}
                    </details>
                    <fieldset className="layer-controls-disabled" disabled={!!selectedLayer.locked || !!selectedLayer.hidden}>
                    {selectedLayer.kind==="text"&&<Section title="텍스트">
                      <label className="shape-direction-label">글꼴<select aria-label="빠른 글꼴" value={selectedLayer.textStyle.fontFamily??"sans"} onChange={e=>{
                        const fontFamily=e.target.value as FontFamily,weights=fontInfo[fontFamily].weights;
                        mutate(d=>cmd.updateTextLayer(d,slide.id,selectedLayer.id,undefined,{fontFamily,...(weights?{fontWeight:weights.reduce((best,w)=>Math.abs(w-selectedLayer.textStyle.fontWeight)<Math.abs(best-selectedLayer.textStyle.fontWeight)?w:best)}:{})}));
                      }}>{fontOptions.map(id=><option value={id} key={id}>{fontInfo[id].name}</option>)}</select></label>
                      <div className="position-grid quick-text-grid">
                        <label>글자 크기 (px)<input aria-label="글자 크기" type="number" min={12} max={240} value={selectedLayer.textStyle.fontSize} onFocus={begin} onBlur={end} onChange={e=>{if(e.target.value!=="")mutate(d=>cmd.updateTextLayer(d,slide.id,selectedLayer.id,undefined,{fontSize:Math.max(12,Math.min(240,+e.target.value))}));}}/></label>
                        <label>글자색<input aria-label="빠른 글자색" type="color" value={selectedLayer.textStyle.color} onPointerDown={begin} onBlur={end} onChange={e=>mutate(d=>cmd.updateTextLayer(d,slide.id,selectedLayer.id,undefined,{color:e.target.value}))}/></label>
                      </div>
                      <button className="button secondary full" aria-pressed={!!selectedLayer.autoFit} onClick={()=>mutate(d=>cmd.setTextAutoFit(d,slide.id,selectedLayer.id,!selectedLayer.autoFit))}>자동 글자 맞춤 · {selectedLayer.autoFit?"켜짐":"꺼짐"}</button>
                      {fitResult?.id===selectedLayer.id&&<p className="layer-control-note">실제 크기 {fitResult.size}px{fitResult.overflow?" · 박스 밖으로 넘침":""}</p>}
                    </Section>}
                    {isImageLayer(selectedLayer)&&selectedLayer.assetId&&<Section title="이미지 도구"><button className="button secondary full inspector-cutout" onClick={()=>openCutout()}><Scissors size={16}/> 이미지 누끼 작업실 열기</button></Section>}
                    <Section title="위치 및 박스 크기">
                      <div className="position-grid">
                        {(
                          ["x", "y", "width", "height", "rotation"] as const
                        ).map((k) => (
                          <label key={k}>
                            {
                              {
                                x: "X",
                                y: "Y",
                                width: "너비",
                                height: "높이",
                                rotation: "회전 °",
                              }[k]
                            }
                            <input
                              type="number"
                              aria-label={{x:"X 위치",y:"Y 위치",width:"박스 너비",height:"박스 높이",rotation:"회전 각도"}[k]}
                              value={selectedLayer[k]}
                              onFocus={begin}
                              onBlur={end}
                              onChange={(e) => {
                                if (e.target.value !== "")
                                  layerChange(selectedLayer.id, {
                                    [k]: Number(e.target.value),
                                  });
                              }}
                            />
                          </label>
                        ))}
                      </div>
                      <Range
                        label="투명도"
                        value={Math.round(selectedLayer.opacity * 100)}
                        min={0}
                        max={100}
                        unit="%"
                        onChange={(v) =>
                          layerChange(selectedLayer.id, { opacity: v / 100 })
                        }
                        begin={begin}
                        end={end}
                      />
                    </Section>
                    <Section title="캔버스 기준 정렬">
                      <div className="canvas-align-grid">
                        {([["left","왼쪽"],["center-x","가로 중앙"],["right","오른쪽"],["top","위쪽"],["center-y","세로 중앙"],["bottom","아래쪽"]] as [AlignTarget,string][]).map(([target,label])=><button className="button secondary" key={target} aria-label={"캔버스 "+label+" 정렬"} onClick={() => mutate(d => cmd.alignLayer(d, slide.id, selectedLayer.id, target))}>{label}</button>)}
                      </div>
                    </Section>
                    {selectedLayer.kind === "text" ? <>
                      <RichTextInspector key={selectedLayer.id}
                        text={selectedLayer.text} label="자유 텍스트 문구"
                        range={currentTextRange("layer",selectedLayer.id)}
                        onRange={range => rememberTextRange({kind:"layer",id:selectedLayer.id},range)}
                        onText={text=>mutate(d=>cmd.updateTextLayer(d,slide.id,selectedLayer.id,text))}
                        onFormat={patch=>applyRichFormat("layer",selectedLayer.id,selectedLayer.text,patch)}
                        begin={begin} end={end}
                      />
                      <TextInspector title="상세 텍스트 스타일" value={selectedLayer.textStyle} begin={begin} end={end} box hidePrimary
                        onStraighten={()=>mutate(d=>cmd.updateTextLayer(cmd.updateFloatingElement(d,slide.id,selectedLayer.id,{rotation:0}),slide.id,selectedLayer.id,undefined,{italic:false}))}
                        onChange={patch=>mutate(d=>cmd.updateTextLayer(d,slide.id,selectedLayer.id,undefined,patch))}/>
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
                      <Section title="이미지 편집">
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
                            <Range label="프레임 곡률" value={selectedLayer.frame.radius} min={0} max={520} onChange={radius=>layerChange(selectedLayer.id,{frame:{...selectedLayer.frame!,radius}})} begin={begin} end={end}/>}
                          <Range label={selectedLayer.frame.cutout?"누끼 테두리":"프레임 테두리"} value={selectedLayer.frame.borderWidth} min={0} max={60} onChange={borderWidth=>layerChange(selectedLayer.id,{frame:{...selectedLayer.frame!,borderWidth}})} begin={begin} end={end}/>
                          {!selectedLayer.frame.cutout&&<label className="color-row"><span>프레임 배경색</span><input type="color" aria-label="프레임 배경색" value={selectedLayer.frame.background} onPointerDown={begin} onBlur={end} onChange={e=>layerChange(selectedLayer.id,{frame:{...selectedLayer.frame!,background:e.target.value}})}/></label>}
                          <label className="color-row"><span>프레임 테두리색</span><input type="color" aria-label="프레임 테두리색" value={selectedLayer.frame.borderColor} onPointerDown={begin} onBlur={end} onChange={e=>layerChange(selectedLayer.id,{frame:{...selectedLayer.frame!,borderColor:e.target.value}})}/></label>
                        </>}
                        <div className="layer-tools">
                          <button className="button secondary" aria-pressed={!!selectedLayer.flipX} onClick={() => layerChange(selectedLayer.id, {flipX: !selectedLayer.flipX})}><FlipHorizontal2 size={15}/> 가로 반전</button>
                          <button className="button secondary" aria-pressed={!!selectedLayer.flipY} onClick={() => layerChange(selectedLayer.id, {flipY: !selectedLayer.flipY})}><FlipVertical2 size={15}/> 세로 반전</button>
                        </div>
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
                    <Section title="레이어 삭제">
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
                    </Section>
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
                {selection?.kind === "field" && <RichTextInspector
                  key={slide.id + selection.id}
                  text={slide.content[selection.id]} label="부분 서식 문구"
                  range={currentTextRange("field", selection.id)}
                  onRange={range => rememberTextRange(selection,range)}
                  onText={text => mutate(d => cmd.updateSlideContent(d,slide.id,{[selection.id]:text}))}
                  onFormat={patch => applyRichFormat("field",selection.id,slide.content[selection.id],patch)}
                  begin={begin} end={end}
                />}
                {selection?.kind === "field" && <TextInspector
                  title={fieldNames[selection.id] + " 개별 스타일"}
                  value={resolvedFieldStyle(slide, selection.id)}
                  onChange={patch => mutate(d => cmd.updateFieldStyle(d, slide.id, selection.id, patch))}
                  onReset={() => mutate(d => cmd.updateFieldStyle(d, slide.id, selection.id, null))}
                  begin={begin} end={end}
                />}
                {rightTab==="edit"&&selection?.kind==="field"&&<Section title="텍스트 위치 및 박스">
                  <div className="position-grid">{(["x","y"] as const).map(k=><label key={k}>{k.toUpperCase()}<input aria-label={k==="x"?"텍스트 X 위치":"텍스트 Y 위치"} type="number" value={slide.offsets[selection.id][k]} onFocus={begin} onBlur={end} onChange={e=>{if(e.target.value!=="")mutate(d=>cmd.setElementOffset(d,slide.id,selection.id,{...slide.offsets[selection.id],[k]:Number(e.target.value)}));}}/></label>)}</div>
                  <div className="position-grid">{(["width","height"] as const).map(k=><label key={k}>{k==="width"?"박스 너비":"박스 높이"} (px)<input aria-label={k==="width"?"기본 텍스트 박스 너비":"기본 텍스트 박스 높이"} type="number" min={20} max={2880} value={slide.fieldBoxes?.[selection.id]?.[k]??""} placeholder={String(Math.max(20,k==="width"?fieldElement?.offsetWidth??1080:fieldElement?.offsetHeight??60))} onFocus={begin} onBlur={end} onChange={e=>mutate(d=>cmd.setFieldBox(d,slide.id,selection.id,{[k]:e.target.value===""?undefined:Number(e.target.value)}))}/></label>)}</div>
                  <button className="button secondary full" onClick={()=>mutate(d=>cmd.setFieldBox(d,slide.id,selection.id,null))}>자동 박스 크기 복원</button>
                  <p className="layer-control-note">빈 값이면 템플릿이 크기를 자동 조절합니다. 높이를 줄이면 문구가 잘릴 수 있습니다.</p>
                </Section>}
                {rightTab==="edit"&&selection?.kind==="photo"&&slide.photo.assetId&&<Section title="사진 도구"><button className="button secondary full" onClick={()=>openCutout()}><Scissors size={16}/> 누끼 작업실 열기</button></Section>}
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
                  <p className="layer-control-note">레이어를 선택해 개별 서체, 색상, 배치를 편집하세요. 텍스트는 더블클릭하면 바로 수정할 수 있습니다.</p>
                  <button className="button secondary full" onClick={addFreeText}><Type size={16}/> 텍스트 추가</button>
                  <button className="button secondary full" onClick={addPhotoFrame}><ImageIcon size={16}/> 사진 프레임 추가</button>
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
                      <label className="color-row" key={key}>
                        <span>{label}</span>
                        <div>
                          <input
                            aria-label={label}
                            type="color"
                            value={slide.style[key]}
                            onPointerDown={begin}
                            onBlur={end}
                            onChange={(e) =>
                              styleChange({ [key]: e.target.value })
                            }
                          />
                          <span>{slide.style[key].toUpperCase()}</span>
                        </div>
                      </label>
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
                      <div className="layer-tools">
                        <button className="button secondary" aria-pressed={!!slide.photo.flipX} onClick={() => photoChange({flipX: !slide.photo.flipX})}><FlipHorizontal2 size={15}/> 가로 반전</button>
                        <button className="button secondary" aria-pressed={!!slide.photo.flipY} onClick={() => photoChange({flipY: !slide.photo.flipY})}><FlipVertical2 size={15}/> 세로 반전</button>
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
      <nav className="mobile-navigation" aria-label="모바일 편집 도구" inert={!!cutoutTarget}>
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
      {cutoutTarget&&<CutoutStudio source={cutoutTarget.source} slideNumber={cutoutTarget.slideNumber} onClose={()=>setCutoutTarget(null)} onApply={addCutout}/>}
      {exportFile && <Modal title="파일 준비 완료" onClose={() => setExportFile(null)}>
        <p className="modal-desc">{exportFile.name} · 다운로드하거나 iPhone 공유 메뉴에서 저장하세요.</p>
        {exportFile.name.endsWith(".png") && <img className="export-preview" src={exportFile.url} alt="내보낸 슬라이드 미리보기" />}
        <div className="export-buttons">
          <a className="button primary full" href={exportFile.url} download={exportFile.name}><Download size={18}/> {exportFile.name} 저장</a>
          {typeof navigator.share === "function" && <button className="button secondary full" onClick={shareExport}><Share2 size={18}/> 공유 / 사진 또는 파일에 저장</button>}
        </div>
      </Modal>}
      {modal === "ai" && <Modal title="AI 명령" onClose={closeModal} wide>
        <AiCommandPanel bridge={mcpBridge}
          preview={raw=>{const prepared=prepareAiPlan(raw);aiPreviewRef.current=prepared;return summarizeAi(prepared);}}
          apply={async()=>{const prepared=aiPreviewRef.current;if(!prepared)throw Error("먼저 명령을 검증하세요.");await commitAiPlan(prepared);aiPreviewRef.current=null;}}
          copyState={async()=>{const d=draftRef.current;if(!d)throw Error("초안 없음");await navigator.clipboard.writeText(JSON.stringify({...editorState(d,revisionRef.current,catalogRef.current,selectedId),assets:searchAssets(catalogRef.current,"")},null,2));}}
          copyGuide={async()=>{await navigator.clipboard.writeText("Carousel Studio에 적용할 JSON 편집 명령으로 응답하세요. 현재 초안 정보가 제공되면 expectedDraftId, expectedRevision을 포함하세요.\n"+AI_COMMAND_GUIDE+"\n예제:\n"+AI_PLAN_EXAMPLE);}}
        />
      </Modal>}
      {modal === "script" && (
        <Modal title="대본으로 슬라이드 만들기" onClose={closeModal} wide>
          <p className="modal-desc">
            빈 줄, 구분선 <code>---</code>, 번호 표기로 슬라이드를 나눕니다. 각
            블록의 첫 줄은 제목, 나머지는 본문이 됩니다.
          </p>
          <textarea
            className="script-input"
            autoFocus
            rows={12}
            placeholder={
              "1. 첫 번째 제목\n본문 내용을 입력하세요.\n\n2. 두 번째 제목\n다음 슬라이드 내용"
            }
            value={script}
            onChange={(e) => setScript(e.target.value)}
          />
          <div className="script-preview">
            <strong>{parsed.length}장 생성 예정</strong>
            <span>기존 슬라이드를 교체합니다. 실행 취소 가능.</span>
          </div>
          <div className="modal-actions">
            <button className="button secondary" onClick={closeModal}>
              취소
            </button>
            <button
              className="button primary"
              disabled={!parsed.length}
              onClick={() => {
                mutate((d) => cmd.replaceSlides(d, parsed));
                selectSlide(parsed[0].id);
                closeModal();
                setLeftTab("slides");
              }}
            >
              슬라이드 생성
            </button>
          </div>
        </Modal>
      )}
      {modal === "cloud" && <Modal title="개인 에셋 동기화" onClose={closeModal}>
        <PrivateCloudPanel ready={privateCloudReady} busy={!!busy} onConnect={connectPrivateCloud} onArchive={connectPrivateArchive} onTemplates={()=>openTemplateGallery("penpot")}/>
      </Modal>}
      {modal === "composition" && <Modal title="구도 검토" onClose={closeModal}><CompositionReview slide={slide} height={draft.height}/></Modal>}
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
          <div className="export-buttons">
            <button
              className="button secondary full"
              onClick={() => void runExport(false)}
            >
              <FileImage size={18} /> {fileName(index)} 다운로드
            </button>
            <button
              className="button primary full"
              onClick={() => void runExport(true)}
            >
              <Download size={18} /> 전체 {draft.slides.length}장 ZIP 다운로드
            </button>
          </div>
        </Modal>
      )}
      {busy && (
        <div className="busy-overlay">
          <div>
            <LoaderCircle className="spin" size={26} />
            <strong>{busy}</strong>
            <p>{busy.includes("프리셋")?"편집 가능한 슬라이드를 준비하고 있습니다.":busy.includes("PNG")||busy.includes("ZIP")?"고해상도 이미지를 준비하고 있습니다.":"잠시만 기다려 주세요."}</p>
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
    </div>
  );
}
