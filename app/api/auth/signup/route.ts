import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { getSafeReturnTo } from "@/app/lib/auth";
import { recordServiceAnalyticsEvent } from "@/app/lib/analytics/server";
import { getCurrentUser } from "@/app/lib/supabase/auth";
import { createClient } from "@/app/lib/supabase/server";
import {
  isSignupPolicyComplete,
  recordSignupPolicyAcceptance,
  SignupPolicyAcceptanceError,
} from "@/app/lib/signupPolicy/server";
import { SIGNUP_POLICIES } from "@/app/lib/signupPolicy/config";
import { completeNewSignupWithEvidence } from "@/app/lib/signupPolicy/signupService";
import { createAdminClient } from "@/app/lib/supabase/admin";
import {GUEST_PREVIEW_COOKIE} from "@/app/lib/purchaseConversion/productionGuestContinuation";
import {CONVERSION_SIGNUP_BOUND_COOKIE,CONVERSION_SIGNUP_BOUND_OPTIONS,prepareConversionSignupRecovery,bindConversionSignupRecovery} from "@/app/lib/purchaseConversion/signupRecovery";
import {saveConversionSignupRecovery} from "@/app/lib/purchaseConversion/signupRecoveryStore";
import {PUBLIC_CONVERSION_GUEST_COOKIE,PUBLIC_CONVERSION_BOUND_COOKIE,PUBLIC_CONVERSION_COOKIE_OPTIONS,preparePublicSignupRecovery,bindPublicSignupRecovery} from "@/app/lib/purchaseConversion/publicGuestRecovery";
import {bindCompatibilityGuestSignup,COMPATIBILITY_GUEST_COOKIE,COMPATIBILITY_GUEST_BOUND_COOKIE,COMPATIBILITY_GUEST_COOKIE_OPTIONS} from "@/app/lib/purchaseConversion/compatibilityGuestRecovery";
import {savePublicSignupRecovery} from "@/app/lib/purchaseConversion/publicGuestRecoveryStore";

type SignupRequest = {
  email?: unknown;
  password?: unknown;
  termsAccepted?: unknown;
  age14OrOlderConfirmed?: unknown;
  returnTo?: unknown;
  captchaToken?: unknown;
  conversionRecoveryConsent?: unknown;
};

function invalidRequest(message: string) {
  return NextResponse.json({ code: "SIGNUP_REQUEST_INVALID", error: message }, { status: 400 });
}

export async function POST(request: NextRequest) {
  let body: SignupRequest;
  try {
    body = await request.json() as SignupRequest;
  } catch {
    return invalidRequest("가입 요청을 확인하지 못했습니다.");
  }

  if (body.termsAccepted !== true || body.age14OrOlderConfirmed !== true) {
    return invalidRequest("만 14세 확인과 이용약관 동의가 모두 필요합니다.");
  }

  const safeReturnTo = getSafeReturnTo(typeof body.returnTo === "string" ? body.returnTo : undefined);
  const currentUser = await getCurrentUser();
  const captchaRequired = process.env.NEXT_PUBLIC_AUTH_CAPTCHA_ENABLED === "true";

  if (
    !currentUser
    && captchaRequired
    && (typeof body.captchaToken !== "string" || !body.captchaToken.trim())
  ) {
    return invalidRequest("보안 확인을 완료해 주세요.");
  }

  try {
    let userId = currentUser?.id;
    let emailVerified = false;
    let createdNewSignup = false;
    let recovery:ReturnType<typeof bindConversionSignupRecovery>=null;
    let recoverySaved=false;
    let publicRecovery:ReturnType<typeof bindPublicSignupRecovery>=null;
    let publicRecoverySaved=false;
    let compatibilityRecovery:ReturnType<typeof bindCompatibilityGuestSignup>=null;

    if (userId) {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      emailVerified = Boolean(data.user?.email_confirmed_at);
    } else {
      if (typeof body.email !== "string" || typeof body.password !== "string" || !body.email || !body.password) {
        return invalidRequest("이메일과 비밀번호를 입력해 주세요.");
      }

      const recoveryCandidate=prepareConversionSignupRecovery(process.env,body.email,safeReturnTo,request.cookies.get(GUEST_PREVIEW_COOKIE)?.value);
      const publicCandidate=preparePublicSignupRecovery(process.env,body.email,safeReturnTo,request.cookies.get(PUBLIC_CONVERSION_GUEST_COOKIE)?.value);
      const signupAttemptId = randomUUID();
      const signup = await completeNewSignupWithEvidence({
        email: body.email,
        password: body.password,
        signupAttemptId,
        signUp: async ({ email, password, signupAttemptId: attemptId }) => {
          const supabase = await createClient();
          const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
              data: { signupAttemptId: attemptId },
              emailRedirectTo: `${request.nextUrl.origin}/auth/callback?signupPolicy=required&returnTo=${encodeURIComponent(safeReturnTo)}`,
              captchaToken: captchaRequired && typeof body.captchaToken === "string"
                ? body.captchaToken
                : undefined,
            },
          });
          return { user: data.user, error };
        },
        getAuthoritativeUser: async (userId) => {
          const { data, error } = await createAdminClient().auth.admin.getUserById(userId);
          return error ? null : data.user;
        },
        recordEvidence: async (userId) => {
          await recordSignupPolicyAcceptance(userId, {
            termsAccepted: true,
            termsVersion: SIGNUP_POLICIES.TERMS.version,
            age14OrOlderConfirmed: true,
            agePolicyVersion: SIGNUP_POLICIES.AGE_14_PLUS.version,
          });
        },
      });

      if (signup.status === "AUTH_FAILED") {
        return NextResponse.json({ code: "SIGNUP_AUTH_FAILED", error: "가입에 실패했습니다." }, { status: 400 });
      }
      if (signup.status === "IDENTITY_AMBIGUOUS") {
        return NextResponse.json({ code: "SIGNUP_IDENTITY_AMBIGUOUS", error: "이미 가입된 계정이거나 가입 상태를 확인할 수 없습니다. 로그인 또는 이메일 인증을 진행해 주세요." }, { status: 409 });
      }

      userId = signup.user.id;
      emailVerified = Boolean(signup.user.email_confirmed_at);
      createdNewSignup = true;
      // Existing signup service has proved this is the newly created account,
      // not a provider-masked duplicate. Never bind against client user IDs.
      if(recoveryCandidate)recovery=bindConversionSignupRecovery(process.env,userId,signup.user.email,recoveryCandidate);
      if(publicCandidate)publicRecovery=bindPublicSignupRecovery(process.env,userId,signup.user.email,publicCandidate);
      compatibilityRecovery=bindCompatibilityGuestSignup(process.env,safeReturnTo,request.cookies.get(COMPATIBILITY_GUEST_COOKIE)?.value,userId,signup.user.email);
    }

    if (currentUser) {
      await recordSignupPolicyAcceptance(userId, {
        termsAccepted: true,
        termsVersion: SIGNUP_POLICIES.TERMS.version,
        age14OrOlderConfirmed: true,
        agePolicyVersion: SIGNUP_POLICIES.AGE_14_PLUS.version,
      });
    }

    const policyComplete = await isSignupPolicyComplete(userId);
    if (createdNewSignup && policyComplete) {
      await recordServiceAnalyticsEvent({ eventName: "SIGNUP_COMPLETED" });
    }

    if(policyComplete&&recovery&&body.conversionRecoveryConsent===true)recoverySaved=await saveConversionSignupRecovery(recovery);
    if(policyComplete&&publicRecovery&&body.conversionRecoveryConsent===true)publicRecoverySaved=await savePublicSignupRecovery(publicRecovery);
    const response=NextResponse.json({ policyComplete, emailVerified, returnTo: safeReturnTo,...(recovery?{conversionRecovery:recoverySaved?"saved":"local"}:publicRecovery?{conversionRecovery:publicRecoverySaved?"saved":"local"}:{}) });
    if(policyComplete&&recovery){
      const remaining=Math.floor((recovery.expiresAt-Date.now())/1000);
      if(remaining>0){
        response.cookies.set(CONVERSION_SIGNUP_BOUND_COOKIE,recovery.boundToken,{...CONVERSION_SIGNUP_BOUND_OPTIONS,maxAge:remaining});
        response.cookies.delete(GUEST_PREVIEW_COOKIE);
      }
    }
    if(policyComplete&&publicRecovery){
      const remaining=Math.floor((publicRecovery.expiresAt-Date.now())/1000);
      if(remaining>0){
        response.cookies.set(PUBLIC_CONVERSION_BOUND_COOKIE,publicRecovery.boundToken,{...PUBLIC_CONVERSION_COOKIE_OPTIONS,maxAge:remaining});
        response.cookies.delete(PUBLIC_CONVERSION_GUEST_COOKIE);
      }
    }
    if(policyComplete&&compatibilityRecovery){
      const remaining=Math.floor((compatibilityRecovery.expiresAt-Date.now())/1000);
      if(remaining>0){response.cookies.set(COMPATIBILITY_GUEST_BOUND_COOKIE,compatibilityRecovery.token,{...COMPATIBILITY_GUEST_COOKIE_OPTIONS,maxAge:remaining});response.cookies.delete(COMPATIBILITY_GUEST_COOKIE);}
    }
    return response;
  } catch (error) {
    if (error instanceof SignupPolicyAcceptanceError) {
      return NextResponse.json({ code: "SIGNUP_POLICY_INCOMPLETE", error: "가입 정책 확인을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: 503 });
    }
    return NextResponse.json({ code: "SIGNUP_FAILED", error: "가입을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: 500 });
  }
}
