import {setupBoardPager} from './board-pager.js';
export function setupBoardAdmin(db) {
  const list = document.getElementById('board-posts');
  const status = document.getElementById('board-status');
  const reload = document.getElementById('reload-board');
  const resetPages = setupBoardPager(posts => {
    list.replaceChildren(...posts.map(post => {
      const li = document.createElement('li');
      const info = document.createElement('span');
      info.textContent = '['+post.category+'] '+post.title;
      const meta = document.createElement('small');
      meta.textContent = post.author+' · '+new Date(post.created_at).toLocaleDateString('ko-KR')+' · 댓글 '+post.board_comments[0].count+'개';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '삭제';
      remove.setAttribute('aria-label',post.title+' 삭제');
      remove.onclick = async () => {
        if (!window.confirm('‘'+post.title+'’ 게시글과 모든 댓글을 삭제할까요? 삭제하면 복구할 수 없습니다.')) return;
        remove.disabled = true;
        try {
          const result = await db.from('board_posts').delete().eq('id',post.id).select('id').maybeSingle();
          if (result.error || !result.data) throw new Error();
          await refresh();
        } catch {
          status.textContent = '삭제 결과를 확인할 수 없습니다. 새로고침 후 다시 확인해 주세요.';
          remove.disabled = false;
        }
      };
      li.append(info,meta,remove);
      return li;
    }));
    status.textContent = '이 페이지 게시글 '+posts.length+'개';
  },status);
  function refresh() { return resetPages('전체',100); }
  reload.onclick = refresh;
  return refresh;
}
