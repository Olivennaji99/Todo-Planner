import { currentAccount, json, publicUser } from "@/lib/server/auth";
import { getStore } from "@/lib/server/db";

/** Who's logged in on this device. ready = accounts are switched on for this site. */
export async function GET() {
  const store = getStore();
  if (!store) return json({ ready: false, user: null });
  try {
    const account = await currentAccount(store);
    return json({ ready: true, user: account ? publicUser(account) : null });
  } catch (e) {
    console.error(e);
    return json({ ready: true, user: null, error: "Couldn't reach the database." }, 500);
  }
}
