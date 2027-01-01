import {readBoard,guestClient} from './board-data.js';
const el = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const id = query.get('post');
const displayDate = value => new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
function title(text) {
  el('heading').textContent = text;
  document.title = text + ' · DOEshop';
}
function bindSubmit(form,save) {
  const field = form.elements.nickname;
  const storageKey = 'doeshop.board.nickname';
  let edited = false;
  function restoreNickname() {
    if (edited) return;
    try { field.value = localStorage.getItem(storageKey) || ''; } catch {}
  }
  restoreNickname();
  field.addEventListener('input', () => { edited = true; });
  window.addEventListener('pageshow', restoreNickname);
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) restoreNickname();
  });
  function rememberNickname(author) {
    try { localStorage.setItem(storageKey,author); } catch {}
    field.value = author;
    edited = false;
  }
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    el('problem').textContent = '등록 중입니다.';
    try { await save(form,rememberNickname); }
    catch { el('problem').textContent = '등록 결과를 확인할 수 없습니다. 목록을 확인한 뒤 다시 시도해 주세요.'; }
    finally { button.disabled = false; }
  };
}
const commentFields = 'id,author,body,created_at';
const commentPageSize = 20;
function commentEntry(comment) {
  const entry = document.createElement('li');
  const by = document.createElement('small');
  by.textContent = comment.author+' · '+displayDate(comment.created_at);
  const body = document.createElement('p');
  body.textContent = comment.body;
  entry.append(by,body);
  return entry;
}
async function openPost() {
  if (!/^\d+$/.test(id || '')) throw new Error('게시글 주소를 확인해 주세요.');
  const [post] = await readBoard('board_posts',{
    select:'category,title,author,created_at,body,totals:board_comments(count),recent:board_comments('+commentFields+')',
    id:'eq.'+id,'recent.order':'id.desc','recent.limit':commentPageSize
  });
  if (!post) throw new Error('삭제되었거나 존재하지 않는 게시글입니다.');
  title(post.title);
  el('kind').textContent = post.category === '자유' ? '자유게시판' : post.category;
  el('byline').textContent = post.author+' · '+displayDate(post.created_at);
  el('body').textContent = post.body;
  let total = post.totals[0].count;
  const list = el('comments');
  const older = el('older-comments');
  let oldest = post.recent.at(-1)?.id;
  list.replaceChildren(...post.recent.reverse().map(commentEntry));
  el('comment-count').textContent = total;
  older.hidden = list.children.length >= total;
  older.onclick = async () => {
    if (older.disabled) return;
    older.disabled = true;
    el('comment-load-status').textContent = '';
    try {
      const page = await readBoard('board_comments',{
        select:commentFields,post_id:'eq.'+id,id:'lt.'+oldest,order:'id.desc',limit:commentPageSize
      });
      if (page.length) oldest = page.at(-1).id;
      list.prepend(...page.reverse().map(commentEntry));
      older.hidden = page.length < commentPageSize || list.children.length >= total;
    } catch {
      el('comment-load-status').textContent = '이전 댓글을 불러오지 못했습니다. 다시 시도해 주세요.';
    } finally { older.disabled = false; }
  };
  el('conversation').hidden = false;
  bindSubmit(el('reply'),async (form,rememberNickname) => {
    const body = form.elements.body.value.trim();
    if (!body) { el('problem').textContent='댓글을 입력해 주세요.';return; }
    const comment = {post_id:id,body};
    const nickname = form.elements.nickname.value.trim();
    if (nickname) comment.author = nickname;
    const db = await guestClient();
    const result = await db.from('board_comments').insert(comment).select(commentFields).single();
    if (result.error) throw result.error;
    form.reset();
    rememberNickname(result.data.author);
    el('problem').textContent = '댓글을 등록했습니다.';
    list.append(commentEntry(result.data));
    el('comment-count').textContent = ++total;
  });
}
if (query.has('new')) {
  title('새 글 쓰기');
  const form = el('start');
  form.hidden = false;
  el('byline').textContent = '로그인 없이 닉네임으로 글을 쓸 수 있습니다.';
  const category = query.get('category');
  form.elements.category.value = ['디아블로4','POE2'].includes(category) ? category : category==='디아블로' ? '디아블로4' : '자유';
  form.elements.title.value = (query.get('title') || '').slice(0,90);
  bindSubmit(form,async (form,rememberNickname) => {
    const title = form.elements.title.value.trim();
    const body = form.elements.body.value.trim();
    if (!title || !body) { el('problem').textContent='제목과 본문을 입력해 주세요.';return; }
    const post = {category:form.elements.category.value,title,body};
    const nickname = form.elements.nickname.value.trim();
    if (nickname) post.author = nickname;
    const db = await guestClient();
    const result = await db.from('board_posts').insert(post).select('id,author').single();
    if (result.error) throw result.error;
    rememberNickname(result.data.author);
    location.replace('thread.html?post='+result.data.id);
  });
} else openPost().catch(error=>{title('게시글 안내');el('problem').textContent=error.message;});
