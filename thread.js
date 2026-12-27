'use strict';
const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const repo = 'DOEshop/doeshop.github.io';
const categories = ['자유', '디아블로4', 'POE2'];
const originalCategory = query.get('category');
const requestedCategory = originalCategory === '디아블로' ? '디아블로4' : originalCategory;
const cat = categories.includes(requestedCategory) ? requestedCategory : '자유';
const suffix = / · [a-f0-9-]{36}$/i;
function title(text) {
  $('heading').textContent = text;
  document.title = text + ' · DOEshop';
}
function widget(mapping, term, composer) {
  $('conversation').hidden = false;
  $('hint').textContent = composer
    ? '아래 작성기에 본문을 입력하고 등록하세요. 첫 메시지가 게시글 본문이 됩니다.'
    : 'GitHub 계정으로 로그인하면 이 페이지에서 댓글을 남길 수 있습니다.';
  const script = document.createElement('script');
  Object.assign(script.dataset, {
    repo, repoId:'R_kgDOWjb-vQ', category:'General', categoryId:'DIC_kwDOWjb-vc4DOe24',
    mapping, term, strict:'1', emitMetadata:'1', reactionsEnabled:'0',
    inputPosition:'bottom', lang:'ko', theme:'light'
  });
  script.src = 'https://giscus.app/client.js';
  script.crossOrigin = 'anonymous';
  script.onerror = () => { $('widgetStatus').textContent = '작성기를 불러오지 못했습니다. 새로고침해 주세요.'; };
  window.addEventListener('message', event => {
    if (event.origin !== 'https://giscus.app' || event.source !== document.querySelector('.giscus-frame')?.contentWindow) return;
    const data = event.data?.giscus;
    if (!data) return;
    if (data.resizeHeight) $('widgetStatus').hidden = true;
    if (!composer || !data.discussion?.totalCommentCount) return;
    const match = /^https:\/\/github\.com\/DOEshop\/doeshop\.github\.io\/discussions\/(\d+)$/i.exec(data.discussion.url);
    if (match) {
      history.replaceState(null, '', '?post=' + match[1]);
      $('conversationTitle').textContent = '본문 및 댓글';
      $('hint').textContent = '게시된 글입니다. 이 페이지의 주소를 공유할 수 있습니다.';
    }
  });
  document.body.append(script);
}
async function openThread() {
  const number = query.get('post');
  if (!/^\d+$/.test(number || '')) throw Error('게시글 주소를 확인해 주세요.');
  const res = await fetch('https://api.github.com/repos/' + repo + '/discussions/' + number);
  if (!res.ok) throw Error(res.status === 404 ? '삭제되었거나 존재하지 않는 글입니다.' : '게시글을 불러오지 못했습니다.');
  const post = await res.json();
  const native = suffix.test(post.title);
  title(post.title.replace(suffix,'').replace(/^\[(디아블로4?|POE2)\]\s*/i,''));
  $('kind').textContent = post.category?.slug === 'announcements' ? '공지' : (/^\[(디아블로4?|POE2)\]/i.exec(post.title)?.[1].toUpperCase().replace(/^디아블로$/, '디아블로4') || '자유');
  $('byline').textContent = [native && post.user?.type === 'Bot' ? '' : post.user?.login, new Date(post.created_at).toLocaleDateString('ko-KR')].filter(Boolean).join(' · ');
  if (native) $('conversationTitle').textContent = '본문 및 댓글';
  else $('body').textContent = (post.body || '').replace(/\*\*([^*]+)\*\*/g,'$1');
  widget('number', number, false);
}
if (query.has('new')) {
  const draft = query.get('draft');
  const subject = (query.get('title') || '').trim().slice(0,90);
  if (subject && /^[a-f0-9-]{36}$/i.test(draft || '')) {
    title(subject);
    $('kind').textContent = cat;
    $('conversationTitle').textContent = '본문 작성';
    widget('specific', (cat === '자유' ? '' : '['+originalCategory+'] ') + subject + ' · ' + draft, true);
  } else {
    title('새 글 쓰기');
    const form = $('start');
    form.hidden = false;
    form.elements.category.value = cat;
    form.addEventListener('submit', e => {
      e.preventDefault();
      const value = form.elements.title.value.trim();
      if (!value) { form.elements.title.focus(); return; }
      location.search = new URLSearchParams({new:'1', category:form.elements.category.value, title:value, draft:crypto.randomUUID()});
    });
  }
} else openThread().catch(e => {title('게시글 안내');$('problem').textContent = e.message;});
