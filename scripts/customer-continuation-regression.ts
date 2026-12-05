import assert from "node:assert/strict";
import {getCustomerContinuation,parseEntryDestination,buildEntryProfileHref,buildEntryReturnPath,buildCustomerAccountHref,getCustomerProfileLoginHref} from "../app/lib/customerEntry/returnTo";
const id="123e4567-e89b-42d3-a456-426614174000";
for(const slug of ["romantic","workplace","friend","business","family/parent-child"]){
  const path="/special-analysis/compatibility/"+slug;
  const d=parseEntryDestination(path);
  assert(d && d.kind==="compatibility");
  assert.equal(buildEntryReturnPath(d,id),path);
  assert.equal(getCustomerContinuation(buildEntryProfileHref(d)),buildEntryProfileHref(d));
  assert.equal(new URL(getCustomerProfileLoginHref(path),"https://example.invalid").searchParams.get("returnTo"),buildEntryProfileHref(d));
}
for(const path of ["/checkout/wealth","/checkout/wealth?profileId="+id,"/ai-consulting","/ai-consulting?entryProfileId="+id,"/mypage?entryReturnTo=/checkout/wealth"]){
  assert.equal(getCustomerContinuation(path),path);
  assert.equal(new URL(buildCustomerAccountHref(path),"https://example.invalid").searchParams.get("entryReturnTo"),path);
}
for(const path of ["//example.com","https://example.com","/checkout/wealth?birthDate=1990-01-01","/checkout/wealth?profileId=bad","/checkout/wealth?profileId="+id+"&x=1","/mypage?entryReturnTo=//example.com","/special-analysis/compatibility/unknown","/ai-consulting?productId=wealth","/checkout/%2e%2e","/admin","/checkout/wealth#test"]){
  assert.equal(getCustomerContinuation(path),null,path);
  assert.equal(buildCustomerAccountHref(path),"/account");
}
assert.equal(getCustomerProfileLoginHref(null),"/auth/login?returnTo=/mypage&origin=guest-navigation");
console.log("customer continuation regression: PASS");
