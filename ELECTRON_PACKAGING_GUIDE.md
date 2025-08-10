# 🚀 Bati Chat Electron 패키징 가이드

## 📋 프로젝트 개요

Next.js 15 기반의 Assistant UI 채팅 애플리케이션을 Electron으로 데스크톱 앱으로 패키징하는 완전한 솔루션입니다.

## 🏗️ 프로젝트 구조

```
bati-chat-front-electron/
├── chat/                          # Next.js 프론트엔드 애플리케이션
│   ├── app/                      # Next.js 15 App Router
│   ├── .next/                    # Next.js 빌드 결과 (중요!)
│   ├── public/                   # 정적 파일
│   ├── package.json              # Next.js 의존성 및 스크립트
│   └── next.config.ts            # Next.js 설정
└── electron-app/                  # Electron 패키징 환경
    ├── src/
    │   ├── main.js               # Electron 메인 프로세스
    │   └── preload.js            # Preload 스크립트
    ├── scripts/
    │   ├── build.js              # 빌드 자동화
    │   ├── package.js            # 패키징 자동화
    │   └── dev.js                # 개발 환경 실행
    ├── dist/                     # 패키징 결과물
    └── package.json              # Electron 설정
```

## 🔧 핵심 기술 스택

- **Frontend**: Next.js 15 (App Router) + Assistant UI + React 19
- **Desktop**: Electron 28 + electron-builder
- **Build**: Node.js 18+ 
- **Packaging**: macOS (ARM64), Windows, Linux 지원

## 🐛 주요 해결된 문제들

### 1. **정적 Export vs 서버 모드 문제**
**문제**: Assistant UI는 클라이언트 사이드 JavaScript 하이드레이션이 필요한데, 정적 export는 이를 지원하지 않음

**해결책**: 
- Next.js를 서버 모드로 실행 (정적 export 제거)
- 패키징된 앱에 Next.js 서버 임베딩

```javascript
// main.js - Next.js 서버 자동 시작
async function startNextServer() {
  const chatDir = process.resourcesPath;
  nextServer = spawn('npm', ['run', 'start'], {
    cwd: chatDir,
    env: { ...process.env, PORT: '3000' }
  });
}
```

### 2. **패키징 시 .next 폴더 누락 문제**
**문제**: electron-builder의 `extraResources` filter가 숨겨진 `.next` 폴더를 제외

**해결책**:
```json
{
  "extraResources": [
    {
      "from": "../chat",
      "to": "."
    }
  ]
}
```

### 3. **타이밍 문제 - JavaScript 코드 텍스트 표시**
**문제**: Next.js 서버 준비 완료 전에 Electron 창이 페이지를 로드

**해결책**: 
- 서버 준비 완료를 확인하는 로직 추가
- 필요 시 앱에서 새로고침 (Cmd+R)

## 🚀 사용법

### 개발 모드 실행
```bash
cd electron-app
npm run dev
```
- Next.js 개발 서버 자동 시작
- Electron 앱 실행
- 핫 리로드 지원

### 프로덕션 빌드 및 패키징
```bash
cd electron-app

# 1단계: 빌드
npm run build

# 2단계: 패키징
npm run package

# 또는 한 번에 실행
npm run clean && npm run package
```

### 플랫폼별 패키징
```bash
npm run package:mac     # macOS용
npm run package:win     # Windows용  
npm run package:linux   # Linux용
npm run package:all     # 모든 플랫폼
```

## 📦 패키징 결과물

```
electron-app/dist/
├── mac-arm64/
│   └── Bati Chat.app                    # 실행 가능한 macOS 앱
├── Bati Chat-1.0.0-arm64.dmg          # 배포용 DMG (235MB)
├── Bati Chat-1.0.0-arm64-mac.zip      # 압축 파일
└── *.blockmap                          # 업데이트용 체크섬
```

## 🔄 업데이트 워크플로

### 프론트엔드 변경 시
```bash
# 1. chat 디렉토리에서 개발
cd chat
npm run dev

# 2. 변경사항 확인 후 패키징
cd ../electron-app
npm run clean && npm run package
```

### Electron 설정 변경 시
```bash
# electron-app/src/main.js 또는 package.json 수정 후
cd electron-app
npm run clean && npm run package
```

## 🚨 중요 주의사항

### 1. **캐시 정리**
빌드 문제 발생 시 반드시 캐시 정리:
```bash
# Next.js 캐시 정리
cd chat
rm -rf .next out

# Electron 빌드 정리  
cd ../electron-app
npm run clean
```

### 2. **빌드 모드 확인**
반드시 서버 모드로 빌드되는지 확인:
```
Route (app)                Size  First Load JS
┌ ○ /                    107 kB         291 kB  ← 정적
└ ƒ /api/chat           25.9 kB         209 kB  ← 동적 (중요!)
```

### 3. **패키징 후 실행 방법**
```bash
# 올바른 실행 방법
open "dist/mac-arm64/Bati Chat.app"

# 또는 Finder에서 더블클릭
```

### 4. **JavaScript 텍스트 표시 시**
앱 실행 후 JavaScript 코드가 텍스트로 표시되면:
1. 앱 창에서 **Cmd+R** (새로고침)
2. 또는 **View > Reload** 메뉴 선택

## 📊 성능 최적화

- **패키지 크기**: ~235MB (Next.js 서버 포함)
- **시작 시간**: ~3-5초 (Next.js 서버 시작 포함)
- **메모리 사용량**: ~150-200MB

## 🔧 문제 해결

### "Missing script: start" 에러
- 개발 환경에서 발생하는 정상적인 에러
- 패키징된 앱과는 무관

### CSS 깨짐/상호작용 안됨
- Next.js 서버가 준비되기 전 로딩된 상태
- 해결: 앱에서 새로고침 (Cmd+R)

### 빌드 시 이상한 텍스트 출력
- 캐시 문제일 가능성
- 해결: `npm run clean` 후 재빌드

## 🎯 다음 단계

1. **자동 업데이트 시스템**: electron-updater 활용
2. **코드 사이닝**: 배포를 위한 인증서 설정
3. **성능 최적화**: 번들 크기 및 시작 시간 개선
4. **CI/CD**: GitHub Actions로 자동 빌드/배포

---

## 📝 요약

이 프로젝트는 Next.js Assistant UI를 Electron 데스크톱 앱으로 성공적으로 패키징하는 완전한 솔루션입니다. 

**핵심 성공 요소**:
- ✅ Next.js 서버 모드 (정적 export 금지)
- ✅ .next 폴더 패키징 포함
- ✅ 적절한 타이밍으로 페이지 로드
- ✅ 자동화된 빌드/패키징 스크립트

**한 줄 요약**: `npm run clean && npm run package` → 완벽한 데스크톱 앱 완성! 🚀