# Carousel Studio — 인스타그램 캐러셀 편집기

Chrome 최신 버전용 개인 로컬 캐러셀 편집기입니다. React + TypeScript + Vite 기반이며 서버, 로그인, 원격 데이터베이스가 필요하지 않습니다. 폰트와 런타임도 빌드 시 앱 내부에 번들됩니다.

## 실행

Node.js 22 이상을 권장합니다.

```sh
npm ci
npm run dev
```

Vite가 출력한 로컬 주소를 Chrome에서 엽니다. 최초 실행 시 샘플 초안(6장)이 생성됩니다.

```sh
npm run build
npm run preview
```

`dist/`가 배포 결과물입니다. 로컬 파일을 더블클릭하는 `file://` 실행 대신 HTTP로 제공해야 합니다.

## GitHub Pages 배포

1. 이 프로젝트의 소스 파일을 GitHub 저장소의 `main` 브랜치에 업로드합니다.
2. Settings → Pages → Build and deployment → Source를 **GitHub Actions**로 지정합니다.
3. `.github/workflows/deploy.yml`이 빌드 및 배포합니다. 첫 배포는 Actions 탭에서 수동 실행할 수도 있습니다.
4. 사용자/프로젝트 Pages URL에서 앱을 엽니다. Vite의 `base: './'`로 하위 경로에서도 동작합니다.

이미 빌드된 파일만 게시하려면 `dist/` 내부를 정적 호스팅 루트에 복사합니다. GitHub Pages 설정과 게시 자체는 사용자가 수행해야 합니다.

## 사용법

- **대본 입력**: 빈 줄, 단독 `---`, 번호가 있는 새 줄로 분리합니다. 각 블록의 첫 줄은 제목, 나머지는 본문입니다. 기존 슬라이드를 교체하며 실행 취소할 수 있습니다.
- **미디어**: 로컬 이미지 다중 선택/드롭, 클릭하여 사진 슬롯에 적용, 파일명 자연 숫자 정렬로 자동 매칭. 사진 드래그 및 X/Y/확대 슬라이더로 크롭 조정.
- **디자인**: 10종 프리셋, 텍스트 직접 편집, 크기/자간/행간/패딩/정렬/강조·배경·텍스트 색상. 글자를 클릭하고 표시된 이동 핸들을 드래그하거나 더블클릭해 오프셋 초기화. 비어 있는 텍스트도 디자인 패널의 텍스트 콘텐츠에서 편집할 수 있습니다.
- **레이어**: 이미지 업로드/미디어에서 추가, 드래그 이동, 모서리 크기, 상단 회전, 정렬 순서, 투명도, 삭제. Shift+크기 조절은 비율 유지. 회전 중 Shift는 15도 단위로 스냅.
- **단축키**: 방향키 1px, Shift+방향키 10px, Delete/Backspace(선택 자유 레이어), Ctrl/Cmd+Z 및 Ctrl/Cmd+Shift+Z(또는 Ctrl+Y). 편집 가능한 텍스트/입력 필드에서는 기본 입력 동작을 우선합니다. 이동 중 Alt로 위치 스냅 일시 해제.
- **초안**: 상단 문서 이름 클릭. 새 초안, 열기, 이름 변경, 복제, 삭제. IndexedDB 800ms 자동 저장. 영구 저장 권한은 브라우저가 승인 여부를 결정합니다.
- **내보내기**: 현재 슬라이드 PNG 또는 전체 ZIP; 1×/2×, 4:5/3:4 선택. 가이드와 편집 UI는 캡처에서 제외합니다.

## 폴더 구조

```
src/
  types/schema.ts          # 편집 상태 JSON 스키마
  store/commands.ts        # 순수 상태 변경 명령
  components/
    SlideCanvas.tsx        # 미리보기, 썸네일, 캡처 공통 렌더러
    Controls.tsx           # 프리셋 및 수치 컨트롤
  lib/
    db.ts                  # IndexedDB 초안/Blob 분리
    sample.ts              # 샘플 초안과 대본 파서
    export.ts              # SnapDOM/JSZip 내보내기
  styles/
    tokens.css             # 브랜드 컬러, 폰트, 여백, 글자 크기 토큰
    app.css                # 일반 CSS
  App.tsx                  # 편집 UI 및 이력(최대 30개)
  main.tsx
tests/                     # 선택 실행 Chromium 스모크 테스트
.github/workflows/deploy.yml
vite.config.ts
```

## 기술 및 저장 관련 참고

- SnapDOM 공식 패키지: `@zumer/snapdom@3.12.0`. [공식 문서](https://snapdom.dev/docs/)의 `snapdom.toBlob(element, { format: 'png', scale, dpr: 1, embedFonts: true })` 사용, 실제 PNG 크기를 확인합니다. html2canvas 미사용.
- 사진은 IndexedDB의 `blobs` 스토어에 원본 저장되고 `drafts`의 JSON은 ID/메타데이터만 저장합니다. 외부 URL을 입력받지 않습니다. PNG/JPG/WebP 등 브라우저가 디코딩하는 로컬 래스터 이미지 지원(SVG 및 외부 리소스가 포함될 수 있는 벡터 파일 제외).
- 동일한 SlideCanvas를 원본 크기로 렌더링해 내보냅니다. 브라우저 렌더러와 SnapDOM 래스터화의 안티앨리어싱 차이 가능성은 있습니다. 미리보기 축소 비율은 출력 해상도에 영향을 주지 않습니다.
- 초안과 사진은 현재 브라우저 프로필 및 사이트 origin에 종속됩니다. 사이트 데이터 삭제, 시크릿 모드 또는 브라우저 저장 정책에 주의하세요. 초안 복제/실행 취소에 안전하도록 원본 Blob의 자동 삭제는 하지 않습니다.
- 해상도 변경 시 기존 좌표는 픽셀값을 유지합니다. 내용이 너무 길거나 이미지를 캔버스 밖으로 이동하는 경우 출력에서 잘릴 수 있으므로 직접 조정하세요.

## 검증 결과

- `npm run build`: TypeScript 검사 및 Vite 프로덕션 빌드 통과.
- 헤드리스 Chromium: 최초 6장, 직접 텍스트 수정 및 새로고침 복원, 1× 1080×1350 PNG, 2× 2160×2880 PNG, 1080×1440 ZIP 6장(01.png–06.png), 로컬 이미지 픽셀 포함, 대본 분할 및 실행 취소 확인.
- 추가 확인: 텍스트 드래그·키보드 이동·더블클릭 초기화, Shift 비율 고정 리사이즈, 회전, 자유 레이어 삭제/Undo, 초안 생성·복제·이름 변경·삭제.
- 표지 1080×1350에서 가이드 제외 원본 크기 DOM 스크린샷과 SnapDOM PNG를 비교: 제목/본문/소제목/키워드 경계 좌표 동일, RGB 픽셀 99.89% 동일, 나머지 픽셀도 채널별 최대 차이 1(본문 투명도 합성). 모든 사용자 입력/레이아웃의 완전한 픽셀 동일성은 보장하지 않습니다.
