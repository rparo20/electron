# Electron 패키징 가이드

Bati Chat 프론트엔드를 Electron 데스크톱 애플리케이션으로 패키징하는 완전 자동화 가이드입니다.

## 📋 목차

1. [프로젝트 구조](#프로젝트-구조)
2. [개발 환경 설정](#개발-환경-설정)
3. [빌드 프로세스](#빌드-프로세스)
4. [패키징 프로세스](#패키징-프로세스)
5. [자동화 스크립트](#자동화-스크립트)
6. [배포 가이드](#배포-가이드)
7. [트러블슈팅](#트러블슈팅)

## 🏗️ 프로젝트 구조

```
bati-chat-front-electron/
├── chat/                          # Next.js 프론트엔드 앱
│   ├── app/                      # Next.js 앱 소스
│   ├── components/               # React 컴포넌트
│   ├── package.json             # 프론트엔드 의존성
│   └── next.config.ts           # Next.js 설정
├── electron-app/                 # Electron 패키징 관련
│   ├── src/
│   │   ├── main.js              # Electron 메인 프로세스
│   │   └── preload.js           # Preload 스크립트
│   ├── scripts/
│   │   ├── build.js             # 빌드 자동화 스크립트
│   │   ├── package.js           # 패키징 자동화 스크립트
│   │   └── dev.js               # 개발용 실행 스크립트
│   ├── build/                   # 빌드 결과물 및 리소스
│   ├── dist/                    # 패키징된 앱 출력
│   ├── docs/                    # 문서화
│   └── package.json             # Electron 의존성
└── CLAUDE.md                     # 프로젝트 가이드
```

## 🚀 개발 환경 설정

### 필수 요구사항

- **Node.js**: v18+ 
- **npm/pnpm**: 최신 버전
- **운영체제별 요구사항**:
  - **macOS**: Xcode Command Line Tools
  - **Windows**: Python 3.x, Visual Studio Build Tools
  - **Linux**: build-essential, libnss3-dev

### 초기 설정

```bash
# 프로젝트 루트에서 실행
cd electron-app

# Electron 의존성 설치
npm install

# 프론트엔드 의존성 설치 (자동으로 수행됨)
cd ../chat && npm install
```

## 🔨 빌드 프로세스

### 1. 수동 빌드

```bash
cd electron-app

# 전체 빌드 프로세스 실행
npm run build
```

### 2. 빌드 프로세스 세부 단계

빌드 스크립트(`scripts/build.js`)가 다음 단계를 자동 수행:

1. **Next.js 프론트엔드 빌드**
   - `next build` 실행
   - Static export 설정 적용
   - `out` 폴더에 정적 파일 생성

2. **Electron용 파일 복사**
   - Next.js export → `build/nextjs-export/`
   - 정적 리소스 복사

3. **앱 아이콘 설정**
   - 기본 아이콘 생성 (교체 권장)

4. **의존성 확인**
   - Electron 의존성 설치 확인

### 3. Next.js 설정 자동 업데이트

빌드 스크립트가 `next.config.ts`를 자동으로 수정하여 static export 활성화:

```typescript
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: {
    unoptimized: true
  },
  // ... 기존 설정
};
```

## 📦 패키징 프로세스

### 1. 현재 플랫폼용 패키징

```bash
cd electron-app

# 현재 운영체제용 패키지 생성
npm run package
```

### 2. 특정 플랫폼용 패키징

```bash
# Windows용
npm run package:win

# macOS용  
npm run package:mac

# Linux용
npm run package:linux

# 모든 플랫폼
npm run package:all
```

### 3. 패키징 결과물

패키징 완료 후 `dist/` 폴더에 다음 파일들이 생성:

- **Windows**: `.exe` 인스톨러, 포터블 앱
- **macOS**: `.dmg` 이미지, `.app` 번들
- **Linux**: `.AppImage`, `.deb` 패키지

## 🤖 자동화 스크립트

### 개발용 실행

```bash
cd electron-app

# 개발 환경 시작 (Next.js dev + Electron)
npm run dev
```

이 스크립트는:
1. Next.js 개발 서버 시작 (`http://localhost:3000`)
2. Electron 앱 시작 (개발 모드)
3. 종료 시 모든 프로세스 정리

### 원클릭 업데이트 패키징

프론트엔드 업데이트 시 다음 스크립트로 전체 프로세스 자동화:

```bash
#!/bin/bash
# update-and-package.sh

echo "🔄 프론트엔드 업데이트 및 패키징 시작..."

cd electron-app

# 1. 최신 코드 pull (선택사항)
# git pull origin main

# 2. 빌드 실행
echo "🔨 빌드 시작..."
npm run build

if [ $? -eq 0 ]; then
  echo "✅ 빌드 완료"
  
  # 3. 패키징 실행
  echo "📦 패키징 시작..."
  npm run package
  
  if [ $? -eq 0 ]; then
    echo "✅ 패키징 완료"
    echo "📁 결과물: $(pwd)/dist/"
  else
    echo "❌ 패키징 실패"
    exit 1
  fi
else
  echo "❌ 빌드 실패"
  exit 1
fi
```

## 🔧 고급 설정

### 앱 아이콘 교체

1. 아이콘 파일을 `electron-app/build/`에 저장:
   - `icon.png` (512x512, Linux용)
   - `icon.ico` (Windows용)
   - `icon.icns` (macOS용)

2. 온라인 도구 활용: [icon-icons.com](https://icon-icons.com/), [icoconvert.com](https://icoconvert.com/)

### 빌드 최적화

`electron-app/package.json`의 `build` 섹션에서 설정 조정:

```json
{
  "build": {
    "compression": "normal",
    "files": [
      "src/**/*",
      "build/**/*",
      "!build/icon-placeholder.svg"
    ],
    "directories": {
      "output": "dist"
    }
  }
}
```

### 자동 업데이터 설정

향후 자동 업데이트 기능을 위한 설정:

```json
{
  "build": {
    "publish": {
      "provider": "github",
      "owner": "your-username",
      "repo": "your-repo"
    }
  }
}
```

## 🌍 배포 가이드

### 1. GitHub Actions 자동 빌드

`.github/workflows/build.yml`:

```yaml
name: Build Electron App

on:
  push:
    tags: ['v*']
  workflow_dispatch:

jobs:
  build:
    runs-on: ${{ matrix.os }}
    strategy:
      matrix:
        os: [macos-latest, ubuntu-latest, windows-latest]
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
          
      - name: Install dependencies
        run: |
          cd electron-app
          npm install
          
      - name: Build and Package
        run: |
          cd electron-app
          npm run build
          npm run package
          
      - name: Upload artifacts
        uses: actions/upload-artifact@v3
        with:
          name: ${{ matrix.os }}-build
          path: electron-app/dist/
```

### 2. 수동 배포

```bash
# 모든 플랫폼 패키징
cd electron-app
npm run package:all

# 결과물 확인
ls -la dist/

# 배포용 압축
tar -czf bati-chat-v1.0.0-all-platforms.tar.gz dist/
```

## 🔍 트러블슈팅

### 일반적인 문제들

#### 1. Next.js 빌드 실패

```bash
# 캐시 클리어
cd chat
rm -rf .next node_modules
npm install
npm run build
```

#### 2. Electron 패키징 실패

```bash
# Electron rebuild
cd electron-app
npm run postinstall
```

#### 3. 아이콘 관련 오류

- `build/icon.*` 파일들이 올바른 형식인지 확인
- 임시로 기본 아이콘 사용: `--publish=never` 옵션 추가

#### 4. 메모리 부족 오류

```bash
# Node.js 메모리 증가
export NODE_OPTIONS="--max-old-space-size=4096"
npm run package
```

### 로그 및 디버깅

```bash
# 상세 로그와 함께 빌드
DEBUG=electron-builder npm run package

# Electron 개발자 도구 활성화
NODE_ENV=development npm run dev
```

### 플랫폼별 주의사항

#### macOS
- 첫 실행 시 "개발자를 확인할 수 없습니다" 경고 → 시스템 환경설정에서 허용
- 코드 사이닝 필요 시 Apple Developer 계정 필요

#### Windows
- Windows Defender가 실행 파일을 차단할 수 있음
- 인증서 서명 권장

#### Linux
- 의존성 패키지 확인: `sudo apt-get install libnss3 libatk-bridge2.0-0 libdrm2`

## 📈 성능 최적화

### 빌드 크기 최적화

1. **불필요한 파일 제외**:
   ```json
   "files": [
     "!**/*.map",
     "!**/node_modules/.cache"
   ]
   ```

2. **압축 설정**:
   ```json
   "compression": "maximum"
   ```

3. **플랫폼별 최적화**:
   - Windows: NSIS 압축 활성화
   - macOS: DMG 최적화
   - Linux: AppImage 압축

### 개발 속도 최적화

- Turbopack 활용 (Next.js dev)
- Incremental 빌드
- 캐시 활용

---

## 🎯 다음 단계

1. **백엔드 통합**: FastAPI (llama-cpp) 서버 포함
2. **자동 업데이터**: electron-updater 구현
3. **CI/CD**: 자동 빌드 및 배포 파이프라인
4. **코드 사이닝**: 보안 인증서 적용
5. **성능 모니터링**: 사용자 분석 추가

---

*이 가이드는 프론트엔드나 백엔드 업데이트 시 자동으로 새 버전을 패키징할 수 있도록 설계되었습니다.*