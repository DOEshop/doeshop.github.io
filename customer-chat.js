import {projectUrl,publishableKey} from './inquiry-config.js?v=2';

let connection;
export function connectCustomer() {
  if (!connection) connection = openSession().catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}

async function openSession() {
  const {createClient} = window.supabase || await import('https://esm.sh/@supabase/supabase-js@2.49.4');
  const makeClient = storageKey => createClient(projectUrl,publishableKey,{
    auth:{detectSessionInUrl:false,...(storageKey ? {storageKey} : {})}
  });
  async function sessionUser(db) {
    const {data,error} = await db.auth.getSession();
    if (error) throw error;
    return data.session?.user;
  }
  let db = makeClient();
  let user = await sessionUser(db);
  if (user && !user.is_anonymous) {
    db = makeClient('doeshop-customer-session');
    user = await sessionUser(db);
  }
  if (!user) {
    const {data,error} = await db.auth.signInAnonymously();
    if (error || !data.user) throw error || new Error('Missing guest session');
    user = data.user;
  }
  return {db,user};
}
