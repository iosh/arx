import { type Approval, parseEip155SignIntent } from "@arx/core/wallet";
import { useTranslation } from "react-i18next";

import { ApprovalHeader } from "@/ui/components/ApprovalHeader";
import { PermitApproval } from "./PermitApproval";
import { SignInApproval } from "./SignInApproval";
import { SignMessageApproval } from "./SignMessageApproval";
import { TypedDataApproval } from "./TypedDataApproval";

type Eip155SignApprovalRecord = Extract<Approval, { type: "sign"; namespace: "eip155" }>;

export function Eip155SignApproval({
  approval,
  onReject,
  rejecting,
}: Readonly<{
  approval: Eip155SignApprovalRecord;
  onReject: () => void;
  rejecting: boolean;
}>) {
  const { t } = useTranslation("approvals");
  const intent = parseEip155SignIntent({ request: approval.request, origin: approval.origin });

  switch (intent.type) {
    case "textMessage":
    case "binaryMessage":
      return (
        <>
          <ApprovalHeader origin={approval.origin} subtitle={t("approvalRequestSignMessage")} />
          <SignMessageApproval approval={approval} message={intent} onReject={onReject} rejecting={rejecting} />
        </>
      );
    case "siwe":
      return (
        <>
          <ApprovalHeader origin={approval.origin} subtitle={t("approvalRequestSignIn")} />
          <SignInApproval
            approval={approval}
            siwe={intent.message}
            domainMatches={intent.domainMatches}
            addressMatches={intent.addressMatches}
            rawMessage={intent.rawMessage}
            onReject={onReject}
            rejecting={rejecting}
          />
        </>
      );
    case "permit":
      return (
        <>
          <ApprovalHeader origin={approval.origin} subtitle={t("approvalRequestPermit")} />
          <PermitApproval
            approval={approval}
            typedData={intent.typedData}
            permit={intent.permit}
            onReject={onReject}
            rejecting={rejecting}
          />
        </>
      );
    case "typedData":
      return (
        <>
          <ApprovalHeader origin={approval.origin} subtitle={t("approvalRequestSignTypedData")} />
          <TypedDataApproval
            approval={approval}
            typedData={intent.typedData}
            chainRef={intent.chainRef}
            displayVerifyingContract={intent.displayVerifyingContract}
            onReject={onReject}
            rejecting={rejecting}
          />
        </>
      );
  }
}
