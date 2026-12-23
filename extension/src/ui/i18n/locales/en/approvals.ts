export const approvals = {
  reject: "Reject",
  rejectAll: "Reject all",
  previousRequest: "Previous request",
  nextRequest: "Next request",
  unlockToReviewRequest: "Unlock ARX to review this request",
  approvalRequestConnect: "Requests to connect wallet",
  approvalRequestAddNetwork: "Requests to add a network",
  approvalRequestAddToken: "Requests to add a token",
  approvalRequestSign: "Requests your signature",
  approvalRequestSignMessage: "Requests to sign a message",
  approvalRequestSignIn: "Requests to sign in",
  approvalRequestSignTypedData: "Requests to sign data",
  approvalRequestPermit: "Requests token approval",
  approvalRequestTransaction: "Requests a transaction",
  approvalCheckingRpc: "Verifying RPC node…",
  approvalAddNetworkPrivacyNotice:
    "Network details are provided by the site. RPC nodes can see addresses and transactions on this network.",
  approvalAddNetworkNameConflict:
    "Same name as your existing {{networkName}}, but a different network. To use {{networkName}}, reject this request.",
  approvalAddNetworkRpcUnreachable: "Could not connect to the RPC node. This network can't be added right now.",
  approvalAddNetworkChainIdMismatch:
    "The RPC node returned Chain ID {{actualChainId}}, which doesn't match the requested {{expectedChainId}}. This network can't be added.",
  approvalAddTokenSymbolConflict:
    "Same symbol as an existing {{symbol}}, but a different contract address. Reject unless you're sure you need this token.",
  approvalAddTokenSharedNotice: "Once added, this token will appear in the asset list for all accounts.",
  approvalMessageSection: "Message",
  approvalSignAction: "Sign",
  approvalSignInAction: "Sign in",
  approvalApproveAction: "Approve",
  approvalNonReadableMessageWarning:
    "This message isn't readable text, so the wallet can't show what it means. Only sign if you know what it's for.",
  approvalSignInTitle: "Sign in to {{domain}}",
  approvalSignInBlockedTitle: "Sign-in request blocked",
  approvalSignInBlockedDescription:
    "{{originHost}} is requesting a sign-in signature for {{targetDomain}}, which could be used to log into {{targetDomain}} with this account. This request was blocked to protect your account.",
  approvalSignInAddressMismatchWarning:
    "This sign-in message is for {{address}}, which doesn't match the signing account.",
  approvalVerifyingContract: "Verifying contract",
  approvalExpiration: "Expires",
  approvalExpiresAt: "Until {{date}}",
  approvalExpiresInDays: "{{days}}d · Until {{date}}",
  approvalNoExpiration: "Never",
  approvalAnyNetwork: "Any network",
  approvalViewRawMessage: "View raw message",
  approvalViewRawData: "View raw data",
  approvalRawMessageTitle: "Raw message",
  approvalRawDataTitle: "Raw data",
  approvalPermitLimitCaption: "Spending limit",
  approvalPermitUnlimited: "Unlimited {{symbol}}",
  approvalPermitSpender: "Spender",
  approvalSpenderPersonalWallet: "Personal wallet address",
  approvalSpenderUnknownContract: "Unknown contract",
  approvalSpenderUnknownAddress: "Unknown address",
  approvalPermitUpToAmount: "up to {{amount}} {{symbol}}",
  approvalPermitAllAmount: "all {{symbol}}",
  approvalPermitBatchAmount: "these tokens",
  approvalPermitUnknownContractWarning:
    "This spender isn't a known app. Once signed, it can transfer {{scope}} from this account at any time.",
  approvalPermitPersonalWalletWarning:
    "This spender isn't a known app—it's a personal wallet address. Once signed, it can transfer {{scope}} from this account at any time.",
  approvalPermitInspectFailedWarning:
    "Couldn't verify this spender's address type. Once signed, it can transfer {{scope}} from this account at any time.",
  approvalPermitNote:
    "Signing doesn't cost a network fee. Once signed, the spender can transfer {{scope}} while valid without asking again.",
  approvalPermitNoteNoExpiration:
    "Signing doesn't cost a network fee. Once signed, the spender can transfer {{scope}} without asking again.",
  approvalTrustSpenderAcknowledge: "I confirm this address is trustworthy",
  approvalSubmitTransactionAction: "Submit transaction",
  approvalContractInteraction: "Contract interaction",
  approvalMethodSelector: "Method",
  approvalBalanceChangesUnavailable: "Balance changes from this contract call can't be previewed right now.",
  approvalOtherBalanceChangesUnavailable:
    "This transaction sends the asset above. Other balance changes can't be previewed right now.",
  approvalSimulationFailedWarning:
    "This transaction failed simulation and will likely fail if submitted. Network fees won't be refunded.",
  approvalSimulationReasonLine: "Failure reason: {{reason}}",
  approvalFeeNotSet: "Not set",
  approvalSetGasLimitManually: "Click to set Gas Limit manually",
  approvalInsufficientNativeBalance: "Not enough {{symbol}} on {{network}} (about {{amount}} {{symbol}} required).",
  approvalTransactionEstimateFailed: "Couldn't estimate transaction fees.",
  approvalApproveUnknownContractWarning:
    "This spender isn't a known app. Once approved, it can transfer {{scope}} from this account at any time.",
  approvalApprovePersonalWalletWarning:
    "This spender isn't a known app—it's a personal wallet address. Once approved, it can transfer {{scope}} from this account at any time.",
  approvalApproveInspectFailedWarning:
    "Couldn't verify this spender's address type. Once approved, it can transfer {{scope}} from this account at any time.",
  approvalTokenApproveNote:
    "Once approved, the spender can transfer {{scope}} from this account at any time until revoked.",
  approvalEditLimitTitle: "Spending limit",
  approvalEditLimitBalancePreset: "Balance {{amount}}",
  approvalEditLimitUnlimitedPreset: "Unlimited",
  approvalEditLimitHint: "Once the limit is used up, the site will request approval again.",
  approvalLimitTooLarge: "Amount exceeds the maximum allowed limit.",
  approvalNftGrantAllTitle: "All items in collection",
  approvalNftGrantAllCaption: "Grants full transfer permission",
  approvalNftRevokeAllTitle: "Revoke collection approval",
  approvalNftRevokeAllCaption: "Removes full transfer permission",
  approvalNftAllScope: "all items in this collection",
  approvalNftApproveNote:
    "Once approved, the spender can transfer any item in this collection from this account at any time until revoked.",
  approvalCopyRawData: "Copy raw data",
  approvalRawDataCopied: "Raw data copied",
} as const;

export type ApprovalsMessages = Record<keyof typeof approvals, string>;
