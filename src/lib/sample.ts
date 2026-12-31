import {
  blankSlide,
  newDraft,
  type Draft,
  type Layout,
  type Slide,
} from "../types/schema";
const sample = [
  [
    "cover",
    "작은 습관이\n큰 변화를 만든다",
    "하루를 바꾸는 5가지 작은 실천",
    "오늘부터 시작하는 나만의 루틴",
    "01 / 06",
  ],
  [
    "text-only",
    "완벽보다\n시작에 집중하기",
    "01. 시작하기",
    "목표를 작게 쪼개세요. 매일 5분이라도 꾸준히 반복하면 변화가 시작됩니다.",
    "START SMALL",
  ],
  [
    "list",
    "매일의 리듬을\n만드는 방법",
    "02. 루틴 만들기",
    "아침에 물 한 잔 마시기\n오늘의 우선순위 세 가지 적기\n잠들기 전 하루 돌아보기",
    "DAILY CHECKLIST",
  ],
  [
    "quote",
    "작은 행동이 모여\n새로운 나를 만든다",
    "03. 쌓아가기",
    "오늘의 작은 한 걸음은 내일의 큰 차이를 만듭니다.",
    "KEEP GOING",
  ],
  [
    "text-only",
    "잠깐 멈추고\n나를 돌아보기",
    "04. 기록하기",
    "무엇이 좋았는지, 무엇을 바꿀지 적어 보세요. 기록은 나를 이해하는 가장 쉬운 방법입니다.",
    "REFLECT",
  ],
  [
    "outro",
    "오늘,\n무엇부터\n시작할까요?",
    "05. 실천하기",
    "이 글을 저장하고 내일 다시 확인해 보세요.",
    "SAVE FOR LATER",
  ],
] as const;
export function sampleDraft(): Draft {
  const d = newDraft("작은 습관, 큰 변화");
  return {
    ...d,
    slides: sample.map(([layout, title, subtitle, body, keyword], i) => {
      const s = blankSlide(layout);
      const dark = i === 0 || i === 3 || i === 5;
      return {
        ...s,
        content: { title, subtitle, body, keyword },
        style: {
          ...s.style,
          background: dark ? "#182821" : "#f0efdf",
          color: dark ? "#f8f8ef" : "#25382a",
          accent: dark ? "#ceef6c" : "#59784b",
          align: layout === "quote" ? "center" : "left",
          titleSize: i === 0 ? 116 : 100,
        },
      };
    }),
  };
}
export function parseScript(raw: string): Slide[] {
  const clean = raw.replace(/\r\n?/g, "\n").trim();
  if (!clean) return [];
  // Standalone rules, blank lines, and new numbered headings are delimiters.
  const numbering =
    /^\s*(?:\d+[.)](?=\s|[^\d])|\d+\s*번|슬라이드\s*\d+)\s*[:.]?\s*/;
  const blocks: string[][] = [];
  let current: string[] = [];
  const finish = () => {
    if (current.length) {
      blocks.push(current);
      current = [];
    }
  };
  for (const line of clean.split("\n")) {
    const value = line.trim();
    if (!value || /^---+$/.test(value)) {
      finish();
      continue;
    }
    if (numbering.test(value)) {
      finish();
      const title = value.replace(numbering, "").trim();
      if (title) current.push(title);
    } else current.push(value);
  }
  finish();
  return blocks.map((lines, i) => {
    const layout: Layout =
      i === 0 ? "cover" : i === blocks.length - 1 ? "outro" : "text-only";
    return {
      ...blankSlide(layout),
      content: {
        title: lines[0],
        subtitle: "",
        body: lines.slice(1).join("\n"),
        keyword: "",
      },
    };
  });
}
