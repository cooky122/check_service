# 세종신문고 · CampusCare AI

CampusCare AI는 학술정보원 자리 신고와 기타 고장 신고를 한곳에서 처리하는 교내 통합 신고 프로토타입입니다. 학생이 휴대전화에서 신고를 등록하고, 담당자가 현장 확인과 조치 결과를 기록하며, 관리자가 업무 배정과 운영 통계를 확인할 수 있습니다.

## FastAPI 서버와 연결해서 실행

Windows의 프로젝트 루트에서 Python 3.12 가상환경과 의존성을 준비합니다.

```cmd
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```

서버를 실행한 상태에서 다른 터미널을 엽니다. 프로젝트 루트의 `.env.local`에 다음 값을 설정합니다.

```dotenv
VITE_USE_MOCK_API=false
VITE_API_BASE_URL=http://localhost:8000/api
```

```cmd
npm install
npm run dev
```

앱은 `http://localhost:5173`, FastAPI 문서는 `http://localhost:8000/docs`에서 열 수 있습니다. 서버 확인 주소는 `http://localhost:8000/api/health`입니다.

- 서버의 신고, 처리 업무, 좌석 상태와 사진은 `backend/data/campuscare.db`에 저장됩니다. 최초 실행에서 시연 데이터가 생성됩니다. 다른 DB를 사용하려면 `CAMPUSCARE_DB_PATH`를 지정합니다.
- Vite가 다른 주소나 포트를 사용하면 FastAPI를 시작하기 전에 `CAMPUSCARE_CORS_ORIGINS`에 허용할 출처를 쉼표로 구분해 지정합니다. Android USB 테스트의 기본 출처인 `https://localhost`도 필요한 경우 목록에 포함하세요.
- 클라이언트가 `X-Demo-User`로 시연 계정을 선택하면 서버는 해당 계정의 신고·처리 업무와 사진 접근 범위를 적용합니다. 이 방식은 로컬 시연용입니다. 실제 학생 데이터를 받는 운영 배포 전에 로그인과 서버 인증을 연동하세요.
- 관리자 초기화는 연결된 서버 전체의 시연 기록과 첨부를 초기 상태로 복원합니다. Mock 모드의 브라우저 기록은 별도의 저장소를 사용합니다.

## Mock 모드로 실행

Node.js 20.19 이상 또는 22.12 이상과 npm이 필요합니다.

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:5173`을 엽니다. 같은 네트워크의 휴대전화에서는 Vite가 출력하는 Network 주소로 접속할 수 있습니다. 브라우저와 운영체제에 따라 카메라 촬영 버튼이 파일 선택 화면으로 열릴 수 있습니다.

```bash
npm run build
npm run preview
```

서버 없이 실행하려면 `.env.local`에서 `VITE_USE_MOCK_API=true`로 설정하세요. 환경 변수를 설정하지 않은 경우에도 Mock 모드로 실행됩니다.
첫 화면은 학생 홈이며 상단 역할 메뉴에서 역할을 전환할 수 있습니다. `/?roles=1`에서 역할 선택창을 바로 엽니다.

| 환경 변수 | 기본값 | 용도 |
| --- | --- | --- |
| `VITE_USE_MOCK_API` | `true` | 브라우저 기반 시연 API |
| `VITE_API_BASE_URL` | `http://localhost:8000/api` | FastAPI 어댑터 기본 주소 |
| `VITE_CAMPUS_EMERGENCY_LABEL` | 학교 비상 연락망 | 위험 신고 화면의 연락망 이름 |
| `VITE_CAMPUS_EMERGENCY_PHONE` | 비어 있음 | 실제 비상 연락처를 설정하면 전화 링크 표시 |

## 구현 순서

1. 학생 홈과 하단 메뉴, 열람실 배치도, 자리 신고 및 사진 첨부 고장 신고를 구성합니다.
2. 개별 신고와 처리 업무를 연결하고 분류, 중복 탐지, 우선순위, 자동 배정 시연을 적용합니다.
3. 담당자 현장 확인과 학생 타임라인을 연결하고 관리자 배정, 통계, 초기화 화면을 구성합니다.
4. 두 신고의 접수부터 처리 완료까지 점검하고 모바일 화면, 사진 저장, 새로고침, 프로덕션 빌드를 검증합니다.

## 기술 스택과 구현 구조

- React, Vite, TypeScript, React Router
- Tailwind CSS, shadcn/ui Button·Dialog, Lucide React, Noto Sans KR
- Zustand, React Hook Form, Zod, Recharts, Sonner
- FastAPI, Uvicorn, SQLite, Pillow
- 건물 8개, 열람실 3개, 역할별 계정, 신고 유형은 `backend/app/catalog.json`에서 두 모드가 공통으로 사용합니다. 초기 데이터에는 좌석 150개, 자리 신고 24건, 고장 신고 24건이 있습니다.
- `src/types/domain.ts`에 신고 카테고리 판별 유니온과 신고, 처리 업무, 배정, 타임라인 모델이 있습니다.
- `src/features`에 신고 작성과 처리 화면이 있고, `src/services/ai`에 규칙 기반 분류, 중복 판별, 우선순위와 사진 시연 인터페이스가 있습니다.
- `src/services/api/contracts.ts`는 비동기 API 계약이며, `src/services/mock`는 가상 지연이 있는 구현체입니다.
- 서버 모드는 SQLite에 신고와 사진을 저장합니다. Mock 모드는 localStorage에 상태와 사진 메타데이터를 저장하고 IndexedDB에 사진을 저장합니다. 사진은 최대 3장, 원본 한 장당 15MB로 제한하며 긴 변 최대 1600px의 JPEG로 변환합니다.
- 최초 학생은 김예찬이며 담당자 역할에서 학술정보원, 시설관리, 교육기자재, 정보통신 계정을 고를 수 있습니다. 관리자 마이페이지에서 시연 데이터와 새 첨부 파일을 초기화할 수 있습니다.

## 시연 시나리오

### A. 학술정보원 자리 신고

1. 학생의 **신고 → 학술정보원 자리 신고 → 2층 제2열람실 → 24번 좌석**을 선택합니다.
2. **장시간 자리 비움**을 선택하고 제출합니다. 시연 데이터의 기존 업무에 연결됩니다.
3. 상단 역할 메뉴에서 **담당자 → 학술정보원**을 선택합니다. 신고 관리에서 **제2열람실 24번 좌석** 업무를 엽니다.
4. **현장 확인 시작 → 장시간 자리 비움 확인 → 처리 결과 저장**을 선택합니다.
5. **좌석 이용 가능 확인**을 선택하고 현장에서 확인했다는 항목에 체크한 뒤 저장합니다.
6. 학생 화면의 신고 내역에 처리 완료와 타임라인이, 제2열람실 배치도에는 24번 좌석이 이용 가능으로 표시됩니다.

### B. 기타 고장 신고

1. 학생의 **신고 → 기타 고장 신고 → 광개토관 → 4층 → 직접 입력**을 선택하고 **413호 강의실**을 적습니다.
2. **콘센트 및 충전 시설**을 선택합니다. 기존 시연 업무와 통합하려면 선택 항목인 시설 식별 정보에 **오른쪽 벽면 콘센트**를 입력합니다.
3. **카메라 촬영** 또는 **갤러리 선택**으로 사진을 첨부한 뒤 제출합니다. `public/demo-outlet.png`를 시연 사진으로 사용할 수 있습니다.
4. **담당자 → 시설관리 → 신고 관리**에서 새 신고가 연결된 광개토관 413호 콘센트 업무를 엽니다.
5. **현장 확인 시작 → 수리 진행 중 → 처리 결과 저장**, 이후 **수리 완료 → 처리 결과 저장**을 선택합니다.
6. 학생 신고 내역에 수리 결과와 첨부 사진이 표시됩니다. 관리자는 **담당자 배정**에서 업무를 재배정하고 **운영 분석**에서 집계 변화를 볼 수 있습니다.

별도의 시설에서 발생한 고장을 식별할 수 있도록 장소와 유형이 같은 시설 신고는 시설 식별 정보 또는 설명에서 일치하는 위치 단서가 있을 때 통합됩니다. 자리 신고는 같은 좌석에서 같은 세부 유형으로 진행 중인 업무를 찾습니다. 우선순위는 신고 유형별 가중치를 사용하고, 시설 위험 키워드는 별도 즉시 확인 표시를 붙입니다. 사진 분석 결과는 양식 입력을 기반으로 생성한 시연용 요약입니다.

고장 신고의 건물·층 목록과 공통 세부 장소 10개는 `backend/app/catalog.json`에서 관리합니다. 영실관은 세종대학교가 안내하는 이용 층을 적용했습니다. [세종대학교 교내 무선인터넷 이용 범위](https://www.sejong.ac.kr/kor/unilife/wifi-guide.do), [캠퍼스 건물별 규모](https://www.namu.moe/w/%EC%84%B8%EC%A2%85%EB%8C%80%ED%95%99%EA%B5%90/%EC%BA%A0%ED%8D%BC%EC%8A%A4), [대양AI센터 건립 안내](https://www.sejong.ac.kr/news/newsletter/news.do?articleNo=798936&mode=view), [학생회관 층별 안내](https://www.sejong.ac.kr/kor/unilife/student-hall-floormap.do)

## FastAPI 연동

`src/services/api/index.ts`가 환경 변수에 따라 실제 HTTP 어댑터와 브라우저 Mock을 선택합니다. 서버 모드에서 Zustand는 계정별 서버 응답을 화면에 제공하고, 활성 화면은 4초마다 변경 사항을 확인합니다. 신고 접수, 중복 연결, 상태 변경, 담당자 배정, 사진 연결은 SQLite 트랜잭션으로 처리합니다.

| 메서드 | 경로 | 기능 |
| --- | --- | --- |
| GET | `/api/health`, `/api/state` | 서버 상태 및 계정별 화면 데이터 |
| GET | `/api/buildings`, `/api/buildings/{id}/locations` | 건물과 층별 장소 |
| GET | `/api/rooms`, `/api/rooms/{id}/seats` | 열람실과 좌석 |
| POST | `/api/reports` | 신고 접수와 처리 업무 연결 |
| GET | `/api/reports/me`, `/api/reports/{id}` | 본인 신고 목록과 상세 |
| GET | `/api/cases`, `/api/cases/{id}` | 처리 업무 목록과 상세 |
| PATCH | `/api/cases/{id}/status`, `/api/cases/{id}/assignment` | 상태 변경과 배정 |
| PATCH | `/api/seats/{id}/status` | 현장 확인 후 좌석 상태 변경 |
| POST, GET, DELETE | `/api/attachments`, `/api/attachments/{id}` | 사진 업로드, 조회 및 제출 전 삭제 |
| GET | `/api/analytics` | KPI 및 차트 데이터 |
| POST | `/api/demo/reset` | 관리자 시연 데이터 초기화 |

웹 배포 시 정적 서버에서 앱 경로 요청을 `index.html`로 전달하도록 설정하면 상세 화면 주소를 새로 열거나 새로고침할 수 있습니다.

## Android에서 FastAPI 연결 테스트

FastAPI를 PC에서 실행하고 USB 디버깅을 켠 Android 휴대폰을 연결합니다. 다른 터미널의 프로젝트 루트에서 실행합니다.

```cmd
"%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe" reverse tcp:8000 tcp:8000
npm run build
npx cap sync android
npx cap open android
```

Android Studio에서 휴대폰을 선택하고 **Run**을 누릅니다. 디버그 앱은 위의 `http://localhost:8000/api`로 PC와 통신합니다. APK를 배포할 때는 먼저 HTTPS 서버 주소를 `VITE_API_BASE_URL`에 설정한 뒤 웹 빌드와 동기화를 다시 진행합니다.

## 시연 사진

`public/demo-outlet.png`는 내장 ImageGen으로 만든 가상 시설 사진입니다. 생성에 사용한 프롬프트는 다음과 같습니다.

> Use case: photorealistic-natural. Asset type: sample attachment for a Korean university campus facilities reporting prototype. Natural smartphone documentary photograph of a worn ivory two-socket electrical receptacle on a beige wall near the baseboard in an empty modern Korean university classroom, classroom furniture softly out of focus on the left. Subtle damage around the wall plate, daylight, understated natural color. Landscape frame. No people, faces, text, logos or watermark.
