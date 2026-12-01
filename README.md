# 사회정서교육 교과서 수업 길라잡이

전남 중등 사회정서교육을 위한 교과서 수업 길라잡이입니다. 교과서 PDF를 넣고 세부 주제를 고르면, 성취기준을 근거로 맞는 과를 찾아 수업 지도안(한글)·활동지(한글)·PPT 초안을 만듭니다.

만든이 문태고등학교 김현수 · 어드바이스 세종보람중학교 박기윤

## 구성

| 파일 | 하는 일 |
| --- | --- |
| `index.html` | 화면과 모든 기능 (Claude 아티팩트와 같은 파일) |
| `standards.json` | 2022 개정 교과 성취기준 4,451건 |
| `web-shim.js` | Claude 밖에서 열었을 때 AI 호출·파일 받기를 대신하는 스크립트 |
| `api/ai.js` | 버셀 서버 함수. 프롬프트를 Anthropic API로 넘기고 답을 흘려보냄 |

## 버셀 환경변수

| 이름 | 필수 | 설명 |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | 예 | Anthropic API 키. 이 누리집에서 쓰는 AI 요금이 이 키의 계정에 청구됩니다. |
| `SITE_CODE` | 권장 | 참여 코드. 넣어 두면 이 코드를 아는 사람만 AI 기능을 쓸 수 있습니다. |
| `ANTHROPIC_MODEL` | 아니오 | 자료를 쓰는 모델 (기본 `claude-sonnet-5-5`) |
| `ANTHROPIC_MODEL_QUICK` | 아니오 | 학년·교과를 판단하는 빠른 모델 (기본 `claude-haiku-5-5`) |

환경변수를 바꾼 뒤에는 다시 배포해야 적용됩니다.

## 출처

- 교과 성취기준: 교육부 고시 제2022-33호, 데이터셋 [k-curriculum-2022](https://github.com/greatsong/k-curriculum-2022) (greatsong, CC BY 4.0)
- 사회정서교육 체계·영상자료 목록: 에듀넷 사회정서교육
- 사회정서기술·교수법·학생 상황, 설계 절차: [마음잇기](https://maeumitgi.netlify.app) (박기윤 제작)
