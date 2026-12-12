import { json, currentUser, dbErrorMessage } from "../_lib.js";
export async function onRequestGet({ request, env }) {
  try {
    const user = await currentUser(request, env);
    return user ? json({ user }) : json({ user: null }, 401);
  } catch (error) {
    return json({ error: dbErrorMessage(error) }, 503);
  }
}
