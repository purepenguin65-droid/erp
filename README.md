# ERP 데이터 분석 대시보드 및 자동보고서

FastAPI 기반 ERP CSV 분석 웹앱입니다. **Node.js 설치 없이 Python만으로** 실행할 수 있습니다. 4개 CSV 업로드, 유효성 검사, 경영 대시보드, Gemini 경영분석보고서, 원본데이터 조회를 제공합니다.

## 기능

| 카테고리 | 설명 |
|---------|------|
| 데이터입력 | customers, products, sales_orders, sales_order_items CSV 개별 업로드 및 유효성 검사 |
| 대시보드 | KPI 카드 + 8종 차트 (월별매출, 채널, 결제수단, 카테고리, 상태, 등급, TOP상품, 지역) |
| 분석보고서 | Google Gemini AI 기반 경영분석보고서 생성 (Markdown) |
| 원본데이터 | 업로드된 4개 테이블 조회 (검색, 페이지네이션) |

## 사전 요구사항

- Python 3.10+
- Google AI API 키 (Gemini, 분석보고서 기능만 필요)

> Node.js는 **필요 없습니다.** 웹 화면은 FastAPI가 `backend/static/` 정적 파일로 직접 제공합니다.

## 설치 및 실행

### 1. 환경변수 설정 (선택)

분석보고서(Gemini) 기능을 사용하려면 프로젝트 루트에 `.env` 파일을 생성합니다:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

`.env.example`을 참고하세요.

### 2. 서버 실행

```bash
cd backend
pip install -r requirements.txt
python run.py
```

또는 프로젝트 루트에서 `start.bat` 더블클릭

기본 포트는 **8010**입니다. (8000번은 다른 MVP와 충돌 방지)

포트 변경: `.env`에 `PORT=8020` 등으로 설정

### 3. 브라우저 접속

**http://127.0.0.1:8010**

API 문서: http://127.0.0.1:8010/docs

## 사용 방법

1. **데이터입력** 페이지에서 4개 CSV를 업로드하거나 **샘플 데이터 불러오기** 클릭
2. **유효성 검사 실행** 버튼 클릭
3. 검증 통과 후 **대시보드**, **분석보고서**, **원본데이터** 메뉴 이용

## CSV 파일 형식

### customers.csv
`customer_id`, `customer_name`, `customer_type`, `city`, `phone`, `email`, `join_date`, `tier`

- customer_type: 개인, 대리점, 법인
- tier: 휴면, VIP, 일반

### products.csv
`product_id`, `product_name`, `category`, `brand`, `unit_cost_krw`, `unit_price_krw`, `stock_qty`, `status`

### sales_orders.csv
`order_no`, `customer_id`, `order_date`, `status`, `channel`, `payment_method`, `total_amount_krw`

- status: 취소, 반품, 배송중, 주문접수, 배송완료, 결제완료
- channel: 전화, 매장, 온라인, 영업사원
- payment_method: 여신, 현금, 카드, 계좌이체

### sales_order_items.csv
`order_item_id`, `order_no`, `product_id`, `qty`, `unit_price_krw`, `discount_pct`, `amount_krw`

## 프로젝트 구조

```
ERP분석/
├── backend/
│   ├── main.py           # FastAPI 서버 + 웹 UI 제공
│   └── static/           # HTML/CSS/JS (Node.js 불필요)
├── frontend/             # (선택) React 개발용, 실행 필수 아님
├── customers.csv         # 샘플 데이터
├── products.csv
├── sales_orders.csv
├── sales_order_items.csv
├── .env.example
└── README.md
```

## (선택) React 프론트엔드

Node.js가 설치된 환경에서는 `frontend/` 폴더의 React 앱도 별도로 실행할 수 있습니다. 일반 사용 시에는 위 Python 서버만 실행하면 됩니다.

```bash
cd frontend
npm install
npm run dev   # http://localhost:5173
```

## GitHub 저장소

원격 저장소: [purepenguin65-droid/erp](https://github.com/purepenguin65-droid/erp)

### 최초 업로드

```bat
cd C:\Users\user\Downloads\260612\ERP분석
git init
git remote add origin https://github.com/purepenguin65-droid/erp.git
git add -A
git commit -m "Initial commit: ERP analysis web app"
git branch -M main
git push -u origin main
```

> `.env` (API 키)는 `.gitignore`에 포함되어 GitHub에 올라가지 않습니다.

### 수정할 때마다 자동 업로드

`auto-sync.bat`을 실행해 두면 **15초마다 변경사항을 감지**해 자동으로 commit + push 합니다.

```bat
auto-sync.bat
```

GitHub 로그인이 필요합니다 (한 번만):

```bat
gh auth login
```

또는 수동으로 한 번만 push:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\push-once.ps1 "변경 내용 메시지"
```
