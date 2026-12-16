create type public.app_role as enum ('admin', 'vendedor');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select, insert, update, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid())
$$;
revoke execute on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated, service_role;

create policy "roles_select" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "roles_insert_admin" on public.user_roles for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "roles_update_admin" on public.user_roles for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "roles_delete_admin" on public.user_roles for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')) and user_id <> (select auth.uid()));

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  display_name text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "profiles_select" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_member()));
create policy "profiles_insert_own" on public.profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.settings (
  id boolean primary key default true check (id),
  sender_name text not null default 'PlacaSmartNF',
  sender_person text not null default 'Cássio Domingos',
  default_city text not null default 'Nova Friburgo',
  default_state text not null default 'RJ',
  default_country text not null default 'Brasil',
  default_radius_km integer not null default 10,
  default_segments text[] not null default '{}',
  min_score integer not null default 60,
  priority_products text[] not null default '{}',
  hours_start text not null default '09:00',
  hours_end text not null default '18:00',
  min_days_between_contacts integer not null default 7,
  daily_search_limit integer not null default 20,
  automations_paused boolean not null default false,
  updated_at timestamptz not null default now()
);
grant select, update on public.settings to authenticated;
grant all on public.settings to service_role;
alter table public.settings enable row level security;
create policy "settings_select" on public.settings for select to authenticated using ((select public.is_member()));
create policy "settings_update_admin" on public.settings for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
insert into public.settings (id) values (true);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  kind text not null check (kind in ('plaquinha', 'cartao')),
  price_cents integer not null check (price_cents >= 0),
  description text not null default '',
  benefits text[] not null default '{}',
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.products to authenticated;
grant all on public.products to service_role;
alter table public.products enable row level security;
create policy "products_select" on public.products for select to authenticated using ((select public.is_member()));
create policy "products_insert_admin" on public.products for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "products_update_admin" on public.products for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "products_delete_admin" on public.products for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

insert into public.products (slug, name, kind, price_cents, description, benefits, sort_order) values
 ('plaquinha-google', 'Plaquinha Google', 'plaquinha', 10000, 'Facilite as avaliações dos seus clientes e fortaleça a presença do seu negócio no Google.', array['O cliente aproxima o celular ou escaneia o QR Code e abre a página de avaliação','NFC e QR Code na mesma plaquinha','Personalização e configuração incluídas','Sem bateria e sem manutenção'], 1),
 ('plaquinha-instagram', 'Plaquinha Instagram', 'plaquinha', 10000, 'Conecte seus clientes ao seu perfil e transforme cada visita em uma nova conexão.', array['Acesso direto ao perfil do negócio','NFC e QR Code na mesma plaquinha','Personalização e configuração incluídas'], 2),
 ('plaquinha-cardapio', 'Plaquinha Cardápio', 'plaquinha', 10000, 'Seu cardápio digital ao alcance de um toque. Uma experiência prática à mesa.', array['Cardápio digital aberto direto no celular do cliente','Sem aplicativo para instalar','Personalização e configuração incluídas'], 3),
 ('plaquinha-pix', 'Plaquinha Pix', 'plaquinha', 10000, 'Deixe o acesso ao pagamento via Pix mais simples e prático para seus clientes.', array['Acesso rápido ao Pix do negócio','NFC e QR Code na mesma plaquinha','Personalização e configuração incluídas'], 4),
 ('plaquinha-wifi', 'Plaquinha Wi-Fi', 'plaquinha', 10000, 'Compartilhe a senha do seu Wi-Fi com um toque. Seus clientes conectam sozinhos, sem precisar perguntar.', array['O cliente conecta sozinho ao Wi-Fi','Menos interrupções para a equipe','Personalização e configuração incluídas'], 5),
 ('plaquinha-whatsapp', 'Plaquinha WhatsApp', 'plaquinha', 10000, 'Abra a conversa com seu negócio direto no WhatsApp. O cliente aproxima o celular ou escaneia o QR Code e fala com você na hora.', array['Conversa aberta direto no WhatsApp do negócio','NFC e QR Code na mesma plaquinha','Personalização e configuração incluídas'], 6),
 ('cartao-google', 'Cartão Google', 'cartao', 7000, 'Leve a avaliação do seu negócio até o cliente. Com um toque por NFC ou a leitura do QR Code, o cartão abre a página de avaliações no Google.', array['Portátil: acompanha quem atende o cliente','NFC e QR Code no mesmo cartão'], 7),
 ('cartao-instagram', 'Cartão Instagram', 'cartao', 7000, 'Seu perfil sempre à mão. O cliente aproxima o celular do cartão ou escaneia o QR Code para acessar seu Instagram.', array['Portátil: acompanha quem atende o cliente','NFC e QR Code no mesmo cartão'], 8),
 ('cartao-whatsapp', 'Cartão WhatsApp', 'cartao', 7000, 'Transforme cada encontro em uma conversa. Com NFC ou QR Code, o cartão leva o cliente direto ao WhatsApp do seu negócio.', array['Portátil: acompanha quem atende o cliente','NFC e QR Code no mesmo cartão'], 9);

create table public.prospecting_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  created_by uuid,
  created_at timestamptz not null default now()
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  place_id text not null unique,
  name text not null,
  segment text not null default 'Outros',
  address text,
  city text,
  state text,
  country text,
  phone text,
  website text,
  instagram text,
  maps_url text,
  rating numeric(2,1),
  reviews_count integer,
  lat double precision,
  lng double precision,
  source text not null default 'Google Places API',
  purpose text not null default 'Prospecção comercial B2B',
  legal_basis text not null default 'Legítimo interesse (LGPD, art. 7º, IX)',
  collected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid
);
create index companies_city_idx on public.companies (city);
create index companies_segment_idx on public.companies (segment);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null unique references public.companies(id) on delete cascade,
  stage text not null default 'localizada' check (stage in ('localizada','analisado','qualificado','mensagem_preparada','aguardando_aprovacao','contato_realizado','aguardando_resposta','interessado','proposta_enviada','venda_concluida','venda_perdida')),
  score integer check (score between 0 and 100),
  potential text check (potential in ('alto','medio','baixo')),
  recommended_products text[] not null default '{}',
  justification text,
  sales_argument text,
  next_action text,
  analyzed_at timestamptz,
  favorite boolean not null default false,
  notes text not null default '',
  contact_name text,
  product_interest text,
  potential_value_cents integer not null default 0,
  owner_id uuid,
  last_contact_at timestamptz,
  next_activity text,
  next_activity_at timestamptz,
  list_id uuid references public.prospecting_campaigns(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_stage_idx on public.leads (stage);
create index leads_list_id_idx on public.leads (list_id);
create index leads_created_at_idx on public.leads (created_at desc, id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  body text not null,
  product_slug text,
  status text not null default 'aguardando_aprovacao' check (status in ('aguardando_aprovacao','aprovada','enviada','descartada')),
  created_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index messages_lead_id_idx on public.messages (lead_id, created_at desc);
create index messages_status_idx on public.messages (status);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  kind text not null check (kind in ('nota','contato','resposta','etapa','sistema')),
  content text not null,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index conversations_lead_id_idx on public.conversations (lead_id, created_at desc);
create index conversations_kind_idx on public.conversations (kind, created_at);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  description text not null default '',
  total_cents integer not null check (total_cents >= 0),
  sold_at timestamptz not null default now(),
  created_by uuid
);
create index sales_lead_id_idx on public.sales (lead_id);
create index sales_sold_at_idx on public.sales (sold_at);

create table public.followups (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  due_at timestamptz not null,
  note text not null default '',
  done boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index followups_lead_id_idx on public.followups (lead_id);
create index followups_due_idx on public.followups (done, due_at);

create table public.opt_out_list (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  company_name text,
  request_type text not null default 'oposicao' check (request_type in ('oposicao','exclusao')),
  reason text not null default '',
  created_by uuid,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create table public.api_usage (
  day date not null,
  service text not null,
  count integer not null default 0,
  primary key (day, service)
);

grant select, insert, update, delete on public.prospecting_campaigns, public.companies, public.leads, public.messages, public.conversations, public.sales, public.followups, public.opt_out_list to authenticated;
grant select, insert on public.audit_logs to authenticated;
grant select, insert, update on public.api_usage to authenticated;
grant all on public.prospecting_campaigns, public.companies, public.leads, public.messages, public.conversations, public.sales, public.followups, public.opt_out_list, public.audit_logs, public.api_usage to service_role;

do $$
declare t text;
begin
  foreach t in array array['prospecting_campaigns','companies','leads','messages','conversations','sales','followups','opt_out_list'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%s_select" on public.%I for select to authenticated using ((select public.is_member()))', t, t);
    execute format('create policy "%s_insert" on public.%I for insert to authenticated with check ((select public.is_member()))', t, t);
    execute format('create policy "%s_update" on public.%I for update to authenticated using ((select public.is_member())) with check ((select public.is_member()))', t, t);
    execute format('create policy "%s_delete" on public.%I for delete to authenticated using ((select public.is_member()))', t, t);
  end loop;
end $$;

alter table public.audit_logs enable row level security;
create policy "audit_select" on public.audit_logs for select to authenticated using ((select public.is_member()));
create policy "audit_insert" on public.audit_logs for insert to authenticated
  with check ((select public.is_member()) and user_id = (select auth.uid()));

alter table public.api_usage enable row level security;
create policy "usage_select" on public.api_usage for select to authenticated using ((select public.is_member()));
create policy "usage_insert" on public.api_usage for insert to authenticated with check ((select public.is_member()));
create policy "usage_update" on public.api_usage for update to authenticated using ((select public.is_member())) with check ((select public.is_member()));

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
create trigger leads_updated_at before update on public.leads for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products for each row execute function public.set_updated_at();
create trigger settings_updated_at before update on public.settings for each row execute function public.set_updated_at();

create or replace function public.bump_api_usage(_service text)
returns integer language sql security invoker set search_path = public as $$
  insert into public.api_usage (day, service, count) values ((now() at time zone 'America/Sao_Paulo')::date, _service, 1)
  on conflict (day, service) do update set count = public.api_usage.count + 1
  returning count
$$;
revoke execute on function public.bump_api_usage(text) from public, anon;
grant execute on function public.bump_api_usage(text) to authenticated, service_role;

create or replace function public.dashboard_stats()
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'companies', (select count(*) from companies),
    'leads', (select count(*) from leads),
    'qualified', (select count(*) from leads where score >= (select min_score from settings)),
    'contacts', (select count(*) from conversations where kind = 'contato'),
    'responses', (select count(*) from conversations where kind = 'resposta'),
    'proposals', (select count(*) from leads where stage in ('proposta_enviada','venda_concluida')),
    'sales', (select count(*) from sales),
    'revenue_cents', (select coalesce(sum(total_cents), 0) from sales),
    'contacted_leads', (select count(*) from leads where last_contact_at is not null),
    'won_leads', (select count(distinct lead_id) from sales),
    'potential_cents', (select coalesce(sum(potential_value_cents), 0) from leads where stage not in ('venda_concluida','venda_perdida')),
    'stale', (select count(*) from leads where stage in ('contato_realizado','aguardando_resposta','interessado','proposta_enviada') and coalesce(last_contact_at, created_at) < now() - interval '7 days' and (next_activity_at is null or next_activity_at < now()))
  )
$$;
revoke execute on function public.dashboard_stats() from public, anon;
grant execute on function public.dashboard_stats() to authenticated, service_role;

create or replace function public.dashboard_series(_bucket text, _points integer)
returns table (bucket date, companies bigint, contacts bigint, sales bigint, revenue_cents bigint)
language sql stable security invoker set search_path = public as $$
  with b as (
    select (date_trunc(_bucket, (now() at time zone 'America/Sao_Paulo')) - (n || ' ' || _bucket)::interval)::date as d
    from generate_series(0, least(greatest(_points, 1), 60) - 1) n
  )
  select b.d,
    (select count(*) from companies c where date_trunc(_bucket, c.collected_at at time zone 'America/Sao_Paulo')::date = b.d),
    (select count(*) from conversations v where v.kind = 'contato' and date_trunc(_bucket, v.created_at at time zone 'America/Sao_Paulo')::date = b.d),
    (select count(*) from sales s where date_trunc(_bucket, s.sold_at at time zone 'America/Sao_Paulo')::date = b.d),
    (select coalesce(sum(s.total_cents), 0) from sales s where date_trunc(_bucket, s.sold_at at time zone 'America/Sao_Paulo')::date = b.d)
  from b order by b.d
$$;
revoke execute on function public.dashboard_series(text, integer) from public, anon;
grant execute on function public.dashboard_series(text, integer) to authenticated, service_role;

insert into public.user_roles (user_id, role) values ('64f86402-a638-40bb-943b-362e261badb6', 'admin');
insert into public.profiles (user_id, email, display_name) values ('64f86402-a638-40bb-943b-362e261badb6', 'placasmartnf@gmail.com', 'PlacaSmartNF');