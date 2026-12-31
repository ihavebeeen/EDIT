import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  Archive,
  FolderOpen,
  ImagePlus,
  Search,
  Upload,
  Plus,
} from "lucide-react";
import type { AssetMeta, ImportMode, ShapeKind } from "../types/schema";
import { shapeKinds } from "../types/schema";
import { ASSET_ACCEPT, ASSET_DRAG_TYPE, readDrop } from "../lib/assets";
import { getAssetThumb } from "../lib/db";
import ShapeGraphic from "./ShapeGraphic";
import { shapeDefaults, shapeNames } from "../lib/shapeGeometry";
function AssetTile({
  asset,
  onPlace,
}: {
  asset: AssetMeta;
  onPlace: (a: AssetMeta) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null),
    [src, setSrc] = useState("");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true,
      url = "";
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          void getAssetThumb(asset.id)
            .then((blob) => {
              if (!alive || !blob) return;
              url = URL.createObjectURL(blob);
              setSrc(url);
            })
            .catch(() => {});
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(el);
    return () => {
      alive = false;
      observer.disconnect();
      if (url) URL.revokeObjectURL(url);
    };
  }, [asset.id]);
  return (
    <button
      ref={ref}
      className="asset-tile"
      title={asset.path + " · 클릭하여 배치"}
      draggable
      onClick={() => onPlace(asset)}
      onDragStart={(e) => {
        e.dataTransfer.setData(ASSET_DRAG_TYPE, asset.id);
        e.dataTransfer.effectAllowed = "copy";
      }}
    >
      <div className="asset-preview">
        {src ? (
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        ) : (
          <ImagePlus size={20} />
        )}
      </div>
      <div className="asset-tile-label">
        <span>{asset.name}</span>
        <Plus size={13} />
      </div>
    </button>
  );
}
export default function AssetLibrary({
  assets,
  onImport,
  onPlace,
}: {
  assets: AssetMeta[];
  onImport: (files: File[], mode: ImportMode) => Promise<void>;
  onPlace: (a: AssetMeta) => void;
}) {
  const [mode, setMode] = useState<ImportMode>("append"),
    [category, setCategory] = useState(""),
    [query, setQuery] = useState(""),
    [limit, setLimit] = useState(60),
    [over, setOver] = useState(false),
    [reading, setReading] = useState(false),
    [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null),
    folder = useRef<HTMLInputElement>(null);
  const visible = useMemo(() => assets.filter((a) => a.visible), [assets]);
  const categories = useMemo(
    () =>
      Array.from(new Set(visible.map((a) => a.category))).sort((a, b) =>
        a.localeCompare(b, "ko", { numeric: true }),
      ),
    [visible],
  );
  const filtered = useMemo(
    () =>
      visible
        .filter(
          (a) =>
            (!category || category === a.category) &&
            a.name
              .normalize("NFC")
              .toLocaleLowerCase("ko")
              .includes(query.normalize("NFC").toLocaleLowerCase("ko").trim()),
        )
        .sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true })),
    [visible, category, query],
  );
  useEffect(() => {
    setLimit(60);
  }, [category, query, assets]);
  useEffect(() => {
    if (category && !categories.includes(category)) setCategory("");
  }, [category, categories]);
  async function importFiles(files: File[]) {
    if (!files.length) return;
    setError("");
    if (
      mode === "replace" &&
      !confirm(
        "라이브러리 목록을 전체 교체할까요? 기존 슬라이드에 배치한 에셋은 유지됩니다.",
      )
    )
      return;
    await onImport(files, mode);
  }
  async function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    setReading(true);
    setError("");
    try {
      await importFiles(await readDrop(e.dataTransfer));
    } catch (err) {
      setError(err instanceof Error ? err.message : "폴더 읽기 실패");
    } finally {
      setReading(false);
    }
  }
  return (
    <div className="asset-library media-scroll">
      <div className="asset-summary">
        <h2>에셋 라이브러리</h2>
        <span>{visible.length}개</span>
      </div>
      <div className="segmented asset-mode">
        <button
          className={mode === "append" ? "selected" : ""}
          onClick={() => setMode("append")}
        >
          팩 추가
        </button>
        <button
          className={mode === "replace" ? "selected" : ""}
          onClick={() => setMode("replace")}
        >
          전체 교체
        </button>
      </div>
      <div className="asset-upload-buttons">
        <button
          className="button secondary"
          onClick={() => file.current?.click()}
        >
          <Archive size={15} /> 에셋 ZIP
        </button>
        <button
          className="button secondary"
          onClick={() => folder.current?.click()}
        >
          <FolderOpen size={15} /> 폴더
        </button>
      </div>
      <input
        type="file"
        aria-label="에셋 ZIP 업로드"
        ref={file}
        accept={ASSET_ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          void importFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <input
        type="file"
        aria-label="에셋 폴더 불러오기"
        ref={(el) => {
          folder.current = el;
          if (el) el.setAttribute("webkitdirectory", "");
        }}
        multiple
        hidden
        onChange={(e) => {
          void importFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <button
        className={"upload-zone asset-drop" + (over ? " dragging" : "")}
        onClick={() => file.current?.click()}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setOver(true);
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <Upload size={22} />
        <strong>{reading ? "폴더 읽는 중" : "ZIP · 폴더 · 이미지 드롭"}</strong>
        <span>PNG, WEBP, JPG, SVG</span>
      </button>
      {error && <p className="empty-note">{error}</p>}
      <label className="asset-search">
        <Search size={15} />
        <input
          aria-label="에셋 파일명 검색"
          value={query}
          placeholder="파일명 검색"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="category-tabs" role="tablist" aria-label="에셋 카테고리">
        <button
          role="tab"
          aria-selected={!category}
          className={!category ? "active" : ""}
          onClick={() => setCategory("")}
        >
          전체
        </button>
        {categories.map((c) => (
          <button
            role="tab"
            aria-selected={category === c}
            key={c}
            className={category === c ? "active" : ""}
            title={c}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="asset-results">
        <span>{filtered.length}개</span>
        <span>클릭 또는 캔버스로 드래그</span>
      </div>
      <div className="asset-grid">
        {filtered.slice(0, limit).map((a) => (
          <AssetTile key={a.id} asset={a} onPlace={onPlace} />
        ))}
      </div>
      {!filtered.length && (
        <p className="empty-note">
          {visible.length
            ? "일치하는 에셋이 없습니다."
            : "ZIP 또는 폴더를 불러와 에셋을 등록하세요."}
        </p>
      )}
      {limit < filtered.length && (
        <button
          className="button secondary full"
          onClick={() => setLimit((v) => v + 60)}
        >
          더 보기 ({filtered.length - limit})
        </button>
      )}
    </div>
  );
}
export function ShapeLibrary({ onAdd }: { onAdd: (kind: ShapeKind) => void }) {
  return (
    <div className="media-scroll shape-library">
      <div className="asset-summary">
        <h2>내장 도형</h2>
      </div>
      <div className="shape-preset-grid">
        {shapeKinds.map((kind) => {
          const p = {
            ...shapeDefaults(kind),
            text: kind === "badge" ? "NEW" : "",
            fontSize: 38,
            tailLength: 38,
          };
          return (
            <button
              className="shape-preset"
              key={kind}
              onClick={() => onAdd(kind)}
            >
              <div className="shape-preset-preview">
                <ShapeGraphic width={280} height={160} props={p} />
              </div>
              <span>{shapeNames[kind]}</span>
            </button>
          );
        })}
      </div>
      <p className="empty-note">
        도형을 추가한 뒤 우측 속성에서 문구와 모양을 조절하세요.
      </p>
    </div>
  );
}
