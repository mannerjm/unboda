// Trusted server-only adapter for the locked, non-exposed deletion repository.
// Caller supplies a dedicated RPC executor; never construct a service-role client here.
export function makeDeletionRequestRepository(rpc) {
  if (typeof rpc !== "function") throw Error("DELETION_RPC_REQUIRED");
  async function call(name, args) {
    const r = await rpc(name, args);
    if (!r || r.error || r.data === undefined) throw Error("DELETION_RPC_UNVERIFIED");
    return r.data;
  }
  async function operator(action, {ticketId, operatorId, authUserId}) {
    const result = await call("ig_dm_live_deletion_operator", {
      p_action: action, p_ticket: ticketId, p_operator: operatorId, p_auth: authUserId
    });
    if (result === null) return null;
    if (!result || typeof result !== "object" || Array.isArray(result)) throw Error("DELETION_RESULT_UNVERIFIED");
    return result;
  }
  return Object.freeze({
    issue: input => operator("issue", input),
    status: input => operator("status", input),
    execute: input => operator("execute", input),
    capture: async ({p_account, p_person, p_digest, p_event_at}) => {
      const result = await call("ig_dm_live_deletion_capture", {p_account, p_person, p_digest, p_event_at});
      if (typeof result !== "boolean") throw Error("DELETION_CAPTURE_UNVERIFIED");
      return result;
    }
  });
}
