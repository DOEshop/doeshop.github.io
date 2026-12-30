import {boardPosts} from './board-data.js';

function boardMode() {
  if (location.hash === '#board') return 'board';
  if (location.hash === '#diablo-prices' || location.hash === '#poe-prices') return null;
  return 'home';
}
let mode;
const rows = document.getElementById('rows');
const message = document.getElementById('message');
const filters = [...document.querySelectorAll('.filters button')];
let filter = '전체';
let version = 0;
function cell(row,value,cls) {
  const td = row.insertCell();
  td.textContent = value;
  if (cls) td.className = cls;
  return td;
}
async function refresh() {
  const current = ++version;
  if (!mode) return;
  try {
    const posts = await boardPosts(filter,mode === 'board' ? Infinity : 12);
    if (current !== version) return;
    rows.replaceChildren();
    for (const post of posts) {
      const row = rows.insertRow();
      cell(row,post.id,'num');
      const subject = cell(row,'','subject');
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = post.category === '자유' ? '자유게시판' : post.category;
      const link = document.createElement('a');
      link.href = 'thread.html?post=' + post.id;
      link.textContent = post.title;
      subject.append(tag,link);
      cell(row,post.author,'author');
      cell(row,new Date(post.created_at).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}),'date');
      cell(row,post.board_comments[0].count);
    }
    message.textContent = posts.length ? '' : '이 분류에 등록된 글이 없습니다.';
  } catch {
    if (current === version) message.textContent = '게시글을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
  }
}
for (const button of filters) button.onclick = () => {
  filter = button.dataset.category || button.textContent;
  for (const other of filters) other.setAttribute('aria-pressed', String(other===button));
  document.getElementById('write').href = 'thread.html?new=1&category=' + encodeURIComponent(filter);
  rows.replaceChildren();
  message.textContent = '게시글을 불러오는 중입니다.';
  if (filter === '자유' && location.hash !== '#board') location.hash = 'board';
  else refresh();
};
function syncBoard() {
  const next = boardMode();
  if (mode === next) return;
  mode = next;
  document.querySelector('.more').hidden = mode === 'board';
  refresh();
}
window.addEventListener('hashchange',syncBoard);
syncBoard();
window.addEventListener('pageshow',event => { if (event.persisted) refresh(); });
