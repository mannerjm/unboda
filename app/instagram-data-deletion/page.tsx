import LegalDocumentPage from "@/app/components/LegalDocumentPage";
import { buildPublicMetadata } from "@/app/lib/seo";

export const metadata = buildPublicMetadata({
  title: "Instagram 데이터 삭제 안내",
  description: "운보다 Instagram 댓글 및 메시지 자동 안내와 관련된 정보의 삭제 및 처리정지 요청 방법을 안내합니다.",
  path: "/instagram-data-deletion",
});

export default function InstagramDataDeletionPage() {
  return (
    <LegalDocumentPage eyebrow="INSTAGRAM DATA DELETION" title="Instagram 데이터 삭제 안내" summary="운보다 공식 Instagram 계정(@unboda.kr)과의 댓글·메시지 자동 안내에서 처리한 정보의 삭제를 요청할 수 있습니다. 운보다 회원가입은 필요하지 않습니다.">
      <section><h2>1. 삭제를 요청할 수 있는 정보</h2><p>UNBODA Social Automation이 테스트 인증 또는 발송 관리 과정에서 보관한 Instagram 계정·댓글·게시물 식별자, 인증 해시, 처리 상태 및 관련 시각 등 운보다가 관리하는 정보를 대상으로 합니다. 댓글과 DM 원문은 자동화 데이터베이스에 지속적으로 저장하지 않습니다.</p><p>현재 일반 이용자 대상 자동 DM 발송은 중지되어 있습니다. Instagram 자체에 남은 댓글·메시지는 Meta의 서비스에서 별도로 관리됩니다.</p></section>
      <section><h2>2. 삭제 요청 방법</h2><ol><li>운보다 공식 고객지원 이메일 <a className="ub-action-card ub-action-card--inline" href="mailto:support@unboda.kr?subject=Instagram%20%EB%8D%B0%EC%9D%B4%ED%84%B0%20%EC%82%AD%EC%A0%9C%20%EC%9A%94%EC%B2%AD">support@unboda.kr</a>으로 제목을 ‘Instagram 데이터 삭제 요청’으로 보내 주세요.</li><li>본인의 Instagram 사용자 이름(@아이디), 운보다와 댓글 또는 메시지를 주고받은 대략적인 날짜, 원하는 조치(삭제 또는 처리정지)를 적어 주세요.</li><li>담당자가 요청 범위와 본인 여부를 확인하기 위해 필요한 최소 절차를 안내합니다. 비밀번호, 인증번호, 주민등록번호, 카드정보를 보내지 마세요.</li><li>확인 후 운보다가 보유한 삭제 대상 정보를 정리하고 처리 결과 또는 추가 확인 사항을 요청하신 연락처로 안내합니다.</li></ol><p>이 페이지는 삭제 요청을 위한 안내 페이지이며, 페이지 접속만으로 데이터가 자동 삭제되지는 않습니다.</p></section>
      <section><h2>3. 보존 기간과 삭제 범위</h2><p>현재 테스트 인증 정보는 만료 후, 발송 처리 기록은 생성일로부터 7일이 지난 후 5분 간격의 정리 작업으로 삭제합니다. 장애로 정리가 지연되면 확인 후 복구합니다. 삭제 요청이 확인되면 법령상 보존 의무 등 정당한 보존 사유가 없는 대상 정보를 정리합니다. 별도 보존 사유가 있는 경우 그 범위와 이유를 안내합니다.</p><p>운보다의 Instagram 자동화 데이터 삭제는 Instagram 계정 자체를 삭제하거나 운보다 회원 계정·구매 기록을 자동 삭제하는 절차가 아닙니다. 운보다 회원 정보 삭제는 <a className="ub-action-card ub-action-card--inline" href="/privacy">개인정보처리방침</a>을 확인해 주세요.</p></section>
      <section><h2>4. 추가 메시지 및 Meta 서비스</h2><p>상품 링크 안내를 원하지 않으면 확인 답장을 보내지 않거나 Instagram에서 공식 계정을 차단해 주세요. 처리정지 및 삭제 요청은 위 이메일로 접수합니다. Instagram에 남아 있는 댓글과 대화는 Instagram에서 관리할 수 있으며 Meta의 처리에 관한 내용은 <a className="ub-action-card ub-action-card--inline" href="https://privacycenter.instagram.com/policy/">Meta 개인정보처리방침</a>을 참조해 주세요.</p></section>
      <section><h2>5. 문의</h2><p>이메일 <a className="ub-action-card ub-action-card--inline" href="mailto:support@unboda.kr">support@unboda.kr</a> · 고객센터 070-4792-8900</p><p><a className="ub-action-card ub-action-card--inline" href="/privacy">운보다 개인정보처리방침</a> · <a className="ub-action-card ub-action-card--inline" href="/terms">이용약관</a></p><p>안내 기준일: 2026년 12월 4일</p></section>
    </LegalDocumentPage>
  );
}
