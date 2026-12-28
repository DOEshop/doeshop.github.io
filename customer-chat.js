import {projectUrl,publishableKey} from './inquiry-config.js?v=2';

const customerKey = 'doeshop-customer-session';
const legacyKey = 'sb-' + new URL(projectUrl).hostname.split('.')[0] + '-auth-token';
let connection;

export function connectCustomer() {
  if (!connection) {
    // Order forms, chat frames and other tabs may all open the first session at once.
    const opening = navigator.locks
      ? navigator.locks.request('doeshop-customer-connect',openSession)
      : openSession();
    connection = opening.catch(error => {
      connection = undefined;
      throw error;
    });
  }
  return connection;
}

async function openSession() {
  const {createClient} = window.supabase || await import('https://esm.sh/@supabase/supabase-js@2.49.4');
  // Keep existing anonymous customers on the key that owns their conversations.
  // New customers always use the dedicated key, independently of other site logins.
  let key = customerKey;
  if (!localStorage.getItem(customerKey) && JSON.parse(localStorage.getItem(legacyKey))?.user?.is_anonymous) {
    key = legacyKey;
  }
  const db = createClient(projectUrl,publishableKey,{
    auth:{storageKey:key,storage:localStorage,persistSession:true,detectSessionInUrl:false}
  });
  const {data,error} = await db.auth.getSession();
  if (error) throw error;
  let user = data.session?.user;
  if (!user) {
    const signed = await db.auth.signInAnonymously();
    if (signed.error) throw signed.error;
    user = signed.data.user;
  }
  if (!user?.is_anonymous || JSON.parse(localStorage.getItem(key))?.user?.id !== user.id) {
    throw new Error('Customer session could not be persisted');
  }
  return {db,user};
}
