import { NextResponse } from "next/server";
import { AccountAccessError } from "@/app/lib/accounts/server";
import { EntryFoundationError } from "@/app/lib/customerEntry/foundation";
import { isIsolatedEntryPreparationEnabled } from "@/app/lib/customerEntry/isolation";
import { parseEntryDestination, buildEntryReturnPath } from "@/app/lib/customerEntry/returnTo";
import { prepareProfileFoundation } from "@/app/lib/customerEntry/server";
import { isProfileId } from "@/app/lib/profiles/types";
import { resolveLaunchPurchasableProduct } from "@/app/lib/purchases/products";
import { getCurrentUser } from "@/app/lib/supabase/auth";
import { getSpecialAnalysisProduct } from "@/app/lib/specialAnalysisProducts";
import { isDirectCompatibilityPilotEnabled } from "@/app/lib/customerEntry/compatibilityPreparation";
import { getDirectConfirmationSecret } from "@/app/lib/customerEntry/directOrderContract";
import { getPremiumProduct } from "@/app/lib/premiumProductRegistry";

export const dynamic = "force-dynamic";
const reply = (value: object, status = 200) => NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
export async function GET() {
  return reply({ enabled: isIsolatedEntryPreparationEnabled(process.env) });
}
export async function POST(request: Request) {
  if (!isIsolatedEntryPreparationEnabled(process.env)) return reply({ error: "준비 중인 기능입니다." }, 404);
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "잘못된 요청입니다." }, 400);
  const { profileId, destination: target } = body as { profileId?: unknown; destination?: unknown };
  const destination = parseEntryDestination(target);
  if (!isProfileId(profileId) || !destination) return reply({ error: "분석 대상과 상품을 확인해 주세요." }, 400);
  if (destination.kind === "product") {
    const product = resolveLaunchPurchasableProduct(destination.productId);
    const user=await getCurrentUser();
    const specialAllowed=Boolean(user && getSpecialAnalysisProduct(destination.productId) && getDirectConfirmationSecret(process.env) && isDirectCompatibilityPilotEnabled(process.env,user.id));
    if (!product.ok || product.productId !== destination.productId || (!getPremiumProduct(product.productId) && !specialAllowed)) return reply({ error: "지원하지 않는 상품입니다." }, 400);
  }
  if(destination.kind==="compatibility") {
    const user=await getCurrentUser();
    if(!user || !getDirectConfirmationSecret(process.env) || !isDirectCompatibilityPilotEnabled(process.env,user.id)) return reply({error:"준비 중인 기능입니다."},404);
  }
  try {
    await prepareProfileFoundation(profileId, destination.kind==="consulting"?"consulting":"product");
    return reply({ returnTo: buildEntryReturnPath(destination, profileId) });
  } catch (error) {
    if (error instanceof AccountAccessError) return reply({ error: "로그인 및 이메일 인증 상태를 확인해 주세요." }, 403);
    if (error instanceof EntryFoundationError) return reply({ error: error.code === "BIRTH_TIME_CONFIRMATION_REQUIRED" ? "프로필에서 출생시간 확인 여부를 선택해 주세요." : "현재 선택한 프로필과 출생 정보를 다시 확인해 주세요.", code: error.code }, 409);
    return reply({ error: "분석 준비에 실패했습니다. 다시 시도해 주세요." }, 500);
  }
}
