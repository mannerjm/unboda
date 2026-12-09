import "server-only";
import {cookies} from "next/headers";
import {PUBLIC_CONVERSION_GUEST_COOKIE,openPublicGuestPreview} from "./publicGuestRecovery";
import {validateConversionBirthDraft} from "./birthDraft";
import {buildConversionChart} from "./chartPreview";
import type {GuestPreviewSelection} from "../../components/purchaseConversion/ConversionBirthInput";

/** Read-only restoration of the existing encrypted, expiring, product-bound intent.
 * Call only after checking anonymous entry readiness. Never persist new birth data here. */
export async function getPublicGuestSelection(productId:string):Promise<GuestPreviewSelection|undefined>{
 const intent=openPublicGuestPreview(process.env,productId,(await cookies()).get(PUBLIC_CONVERSION_GUEST_COOKIE)?.value);
 const restored=intent?validateConversionBirthDraft(intent.draft,productId,new Date(),intent.confirmedSolarDate):null;
 const chart=restored?.valid?buildConversionChart(restored.value,productId):null;
 const initialSelection=intent&&restored?.valid&&chart?{draft:intent.draft,birth:restored.value,chart,confirmedSolarDate:intent.confirmedSolarDate}:undefined;
 return initialSelection;
}
