-- New items inherit category visibility. Staff-only INSERT policies still apply.
grant insert (category_hidden) on public.diablo_prices, public.poe_prices to authenticated;
