# 국내 CCTV 자료원 검토 · 2026-09-08

사용자가 제시한 FSLab의 ‘교통정보CCTV - CCTV와 로드뷰’ 공식 Google Play 설명에서 출처를 확인했다.

- 앱 공식 설명: https://play.google.com/store/apps/details?hl=ko&id=com.fslab.trfcctv
- CCTV: 도시교통정보센터 UTIC 개방데이터 및 국가교통정보센터 ITS 오픈데이터라고 개발자가 명시한다.
- 지도·교통정보·지적도·자전거도로·지형도·로드뷰·해상로드뷰: 카카오맵 SDK라고 명시한다. 정확한 내부 호출 경로나 캐시 구현은 공개 설명만으로 확인하지 않았다.
- ITS CCTV API: https://its.go.kr/opendata/opendataList?service=cctv — 인증키, 경위도 영역, 도로 유형, 영상 유형을 받아 CCTV 이름·좌표·해상도·영상 주소를 제공한다. HTTPS HLS/MP4 구분이 있어 HTTPS 사이트의 영상 연결 후보로 검토할 수 있다.
- UTIC: https://www.utic.go.kr/guide/newUtisData.do 및 https://www.utic.go.kr/guide/utisRefCctv.do — 키와 IP 인증을 통한 CCTV URL 서비스. 공개 목록 범위와 웹 지도의 범위가 다를 수 있으며, 고속도로·국도 영상은 ITS를 참조하도록 안내한다.

권장 후속 구성: 국내에서는 정식 발급 키와 사용 조건에 맞춘 ITS 및 UTIC 영상 후보를 우선 조회하고, 현재 Windy 연결을 함께 제공한다. 실제 좌표·출처·수집 시각과 영상 상태를 표시하며 로드뷰를 실시간 CCTV로 표시하지 않는다. UTIC IP 인증은 현재 배포 환경의 외부 요청 IP 구조와 맞는지 별도 확인해야 한다.

이 검토에서 새 인증키 신청, 유료 가입, 영상 API 연동 또는 영상 수 증가를 완료한 것은 아니다. 개발자 앱의 키나 비공개 API를 추출하지 않았다.
