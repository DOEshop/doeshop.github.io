import {projectUrl,publishableKey} from './inquiry-config.js';

export async function readBoard(table,params) {
  const url = new URL('/rest/v1/' + table,projectUrl);
  url.search = new URLSearchParams(params);
  const response = await fetch(url,{headers:{apikey:publishableKey},cache:'no-store'});
  if (!response.ok) throw new Error('게시판을 불러오지 못했습니다.');
  return response.json();
}

export async function boardPosts(category,limit) {
  const posts = [];
  for (;;) {
    const params = {select:'id,title,category,author,created_at,board_comments(count)',order:'id.desc',limit:Math.min(limit-posts.length,100)};
    if (category !== '전체') params.category = 'eq.' + category;
    if (posts.length) params.id = 'lt.' + posts.at(-1).id;
    const page = await readBoard('board_posts',params);
    posts.push(...page);
    if (page.length < params.limit || posts.length === limit) return posts;
  }
}

let client;
export async function guestClient() {
  if (!client) {
    const {createClient} = await import('https://esm.sh/@supabase/supabase-js@2.49.4');
    client = createClient(projectUrl,publishableKey,{auth:{storageKey:'doeshop-board-guest',detectSessionInUrl:false}});
  }
  const {data,error} = await client.auth.getSession();
  if (error) throw error;
  if (!data.session) {
    const result = await client.auth.signInAnonymously();
    if (result.error) throw result.error;
  }
  return client;
}
