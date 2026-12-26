# Numberbomb

Apple 스타일의 정갈한 시한폭탄 사칙연산 타임어택 신기록 PWA입니다.

- **라이브 URL**: https://devsunni.github.io/bomb-math-pwa/
- **주요 기능**:
  - 4명의 캐릭터가 심지가 타들어가는 시한폭탄을 패스하는 SVG 릴레이 애니메이션
  - 스톱워치(`MM:SS.ms`) 타이머 + 마지막 10초 긴박 연출 & `BOOM!` 피니시
  - 5개 연산 모드(`+`, `−`, `×`, `÷`, `복합`) × 3단계 난이도(`쉬움 1~2학년`, `보통 3~4학년`, `어려움 5~6학년`) × 커스텀 제한 시간(10초~300초)
  - 오락실 펀치게임 스타일 TOP 5 신기록 랭킹(조합별 분리 저장, 한글 IME 안전 입력)
  - Zero-build 오프라인 설치형 PWA (`manifest.json`, `sw.js`, `#N` 단선 모노그램 아이콘)

## 테스트

```bash
node --test tests/*.test.js
```
