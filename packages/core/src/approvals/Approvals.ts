import type { CoreTime } from "../time.js";
import { ApprovalCancelledError, ApprovalNotFoundError, ApprovalRejectedError } from "./errors.js";
import type {
  Approval,
  ApprovalId,
  ApprovalInput,
  ApprovalRequest,
  ApprovalResult,
  ApprovalsChanged,
  ApproveInput,
} from "./types.js";

export type ApprovalsOptions = Readonly<{
  time: Pick<CoreTime, "now">;
  publishChanged(change: ApprovalsChanged): void;
}>;

type PendingApproval = Readonly<{
  approval: Approval;
  resolve(input?: ApprovalInput): void;
  reject(error: Error): void;
}>;

/** Delivers the wallet's answer to the caller that requested approval. */
export class Approvals {
  readonly #time: ApprovalsOptions["time"];
  readonly #publishChanged: ApprovalsOptions["publishChanged"];
  readonly #pending = new Map<ApprovalId, PendingApproval>();

  constructor(options: ApprovalsOptions) {
    this.#time = options.time;
    this.#publishChanged = options.publishChanged;
  }

  get(approvalId: ApprovalId): Approval | null {
    return this.#pending.get(approvalId)?.approval ?? null;
  }

  list(): readonly Approval[] {
    return Array.from(this.#pending.values(), ({ approval }) => approval);
  }

  request<TRequest extends ApprovalRequest>(request: TRequest): Promise<ApprovalResult<TRequest>> {
    return new Promise((resolve, reject) => {
      const approvalId = globalThis.crypto.randomUUID();
      this.#pending.set(approvalId, {
        approval: { ...request, approvalId, createdAt: this.#time.now() },
        resolve: resolve as (input?: ApprovalInput) => void,
        reject,
      });
      this.#publishChanged({ type: "approvalsChanged", approvalIds: [approvalId] });
    });
  }

  approve(response: ApproveInput): void {
    const pending = this.#getPending(response.approvalId);
    this.#remove([response.approvalId]);
    pending.resolve("input" in response ? response.input : undefined);
  }

  reject(approvalId: ApprovalId): void {
    const pending = this.#getPending(approvalId);
    this.#remove([approvalId]);
    pending.reject(new ApprovalRejectedError());
  }

  rejectAll(): void {
    const ids = [...this.#pending.keys()];
    for (const pending of this.#remove(ids)) pending.reject(new ApprovalRejectedError());
  }

  cancel(approvalIds: readonly ApprovalId[]): void {
    for (const pending of this.#remove(approvalIds)) pending.reject(new ApprovalCancelledError());
  }

  #getPending(approvalId: ApprovalId): PendingApproval {
    const pending = this.#pending.get(approvalId);
    if (!pending) throw new ApprovalNotFoundError(approvalId);
    return pending;
  }

  #remove(approvalIds: readonly ApprovalId[]): PendingApproval[] {
    const removed: PendingApproval[] = [];
    for (const approvalId of approvalIds) {
      const pending = this.#pending.get(approvalId);
      if (!pending) continue;
      this.#pending.delete(approvalId);
      removed.push(pending);
    }
    if (removed.length) {
      this.#publishChanged({
        type: "approvalsChanged",
        approvalIds: removed.map(({ approval }) => approval.approvalId),
      });
    }
    return removed;
  }
}
