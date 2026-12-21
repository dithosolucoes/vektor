import type { ExtendedNodeTypeId } from './extendedNodeTypes.ts';
import type { NodeTypeId } from './types.ts';

export type NodeSpecFieldType = 'text' | 'number' | 'select' | 'boolean';

export interface NodeSpecField {
  key: string;
  label: string;
  type: NodeSpecFieldType;
  placeholder?: string;
  suffix?: string;
  options?: string[];
  defaultValue?: string | number | boolean;
}

export type ExtendedCardKind =
  | 'meta_structure'
  | 'meta_audience'
  | 'meta_ad_action'
  | 'ig_visual'
  | 'ig_signal'
  | 'google_search_card'
  | 'video_player'
  | 'channel_outbound'
  | 'channel_comm_app'
  | 'channel_partner_offline'
  | 'tracking_signal'
  | 'page_browser'
  | 'ecom_logistics'
  | 'saas_lifecycle'
  | 'billing_risk'
  | 'email_event'
  | 'sales_pipeline'
  | 'cs_experience'
  | 'ai_flow_node'
  | 'launch_phase'
  | 'meta_infra';

export interface ExtendedNodeSpecDefinition {
  kind: ExtendedCardKind;
  badgeTag: string;
  accentTone: 'blue' | 'indigo' | 'violet' | 'pink' | 'rose' | 'amber' | 'emerald' | 'teal' | 'sky' | 'slate' | 'red';
  width: number;
  height: number;
  fields: NodeSpecField[];
}

export type NodeSpecValues = Record<string, string | number | boolean>;

const F = {
  budget: (label = 'Orçamento / dia'): NodeSpecField => ({ key: 'dailyBudget', label, type: 'number', suffix: 'R$', defaultValue: 0 }),
  audience: (placeholder = 'Ex.: Mulheres 25-44, interesse Pet'): NodeSpecField => ({ key: 'audience', label: 'Público / Segmento', type: 'text', placeholder }),
  window: (def = '30d'): NodeSpecField => ({ key: 'window', label: 'Janela', type: 'select', options: ['7d', '14d', '30d', '60d', '90d', '180d', '365d'], defaultValue: def }),
  cta: (def = 'Saiba mais'): NodeSpecField => ({ key: 'cta', label: 'Botão (CTA)', type: 'select', options: ['Saiba mais', 'Comprar agora', 'Enviar mensagem', 'Cadastre-se', 'Assistir mais', 'Falar no WhatsApp'], defaultValue: def }),
  destUrl: (): NodeSpecField => ({ key: 'destUrl', label: 'Destino / URL', type: 'text', placeholder: 'https://...' }),
  status: (options = ['Ativo', 'Pausado', 'Rascunho']): NodeSpecField => ({ key: 'status', label: 'Status', type: 'select', options, defaultValue: options[0] }),
  keyword: (): NodeSpecField => ({ key: 'keyword', label: 'Palavra-chave / Gatilho', type: 'text', placeholder: 'Ex.: EU QUERO' }),
  owner: (placeholder = 'Ex.: Equipe / SDR'): NodeSpecField => ({ key: 'owner', label: 'Responsável', type: 'text', placeholder }),
  sla: (def = 15): NodeSpecField => ({ key: 'slaMinutes', label: 'Prazo / SLA', type: 'number', suffix: 'min', defaultValue: def }),
  message: (label = 'Mensagem / Script'): NodeSpecField => ({ key: 'message', label, type: 'text', placeholder: 'Texto ou instrução principal...' }),
  format: (options: string[]): NodeSpecField => ({ key: 'format', label: 'Formato', type: 'select', options, defaultValue: options[0] }),
  platform: (options: string[]): NodeSpecField => ({ key: 'platform', label: 'Plataforma', type: 'select', options, defaultValue: options[0] }),
  active: (label = 'Regra ativa'): NodeSpecField => ({ key: 'active', label, type: 'boolean', defaultValue: true }),
};

export const EXTENDED_NODE_SPECS: Record<ExtendedNodeTypeId, ExtendedNodeSpecDefinition> = {
  // 1. Meta Ads & Instagram (19)
  meta_campaign: {
    kind: 'meta_structure', badgeTag: 'CAMPANHA', accentTone: 'blue', width: 274, height: 224,
    fields: [
      { key: 'objective', label: 'Objetivo Meta', type: 'select', options: ['Vendas', 'Leads', 'Mensagens', 'Engajamento', 'Tráfego', 'Reconhecimento'], defaultValue: 'Vendas' },
      { key: 'bidStrategy', label: 'Orçamento / Lance', type: 'select', options: ['CBO (Campanha)', 'ABO (Conjunto)', 'Menor Custo', 'Cost Cap', 'ROAS Alvo'], defaultValue: 'CBO (Campanha)' },
      F.budget(),
      F.status(['Ativa', 'Em aprendizado', 'Pausada']),
    ],
  },
  meta_ad_set: {
    kind: 'meta_structure', badgeTag: 'AD SET', accentTone: 'blue', width: 274, height: 224,
    fields: [
      F.audience(),
      { key: 'placement', label: 'Posicionamento', type: 'select', options: ['Advantage+ (Auto)', 'Reels + Stories', 'Feed IG/FB', 'WhatsApp Status', 'Audience Network'], defaultValue: 'Advantage+ (Auto)' },
      { key: 'attribution', label: 'Atribuição', type: 'select', options: ['7d clique / 1d view', '1d clique', '7d clique'], defaultValue: '7d clique / 1d view' },
      F.budget(),
    ],
  },
  meta_ad_creative: {
    kind: 'meta_structure', badgeTag: 'CRIATIVO', accentTone: 'indigo', width: 274, height: 232,
    fields: [
      F.format(['Vídeo 9:16 (Reels)', 'UGC Nativo', 'Carrossel', 'Estático 4:5', 'Coleção']),
      { key: 'headline', label: 'Gancho / Headline', type: 'text', placeholder: 'Ex.: Pare de pagar caro em...' },
      F.cta(),
      F.destUrl(),
    ],
  },
  meta_retargeting: {
    kind: 'meta_audience', badgeTag: 'RETARGET', accentTone: 'violet', width: 266, height: 196,
    fields: [
      { key: 'source', label: 'Evento de origem', type: 'select', options: ['Visitou site', 'Abandonou checkout', 'Engajou IG', 'Viu 50%+ vídeo', 'Iniciou conversa WA'], defaultValue: 'Visitou site' },
      F.window('30d'),
      { key: 'excludeBuyers', label: 'Excluir compradores', type: 'boolean', defaultValue: true },
    ],
  },
  meta_custom_audience: {
    kind: 'meta_audience', badgeTag: 'CUSTOM', accentTone: 'blue', width: 266, height: 196,
    fields: [
      { key: 'source', label: 'Tipo de lista', type: 'select', options: ['Lista CRM (CSV)', 'Compradores 180d', 'Leads ativos', 'Exclusão negativa', 'Lista Pixel'], defaultValue: 'Lista CRM (CSV)' },
      { key: 'estimatedSize', label: 'Tamanho estimado', type: 'number', suffix: 'contatos', defaultValue: 0 },
      F.window('180d'),
    ],
  },
  meta_lookalike: {
    kind: 'meta_audience', badgeTag: 'LAL', accentTone: 'indigo', width: 266, height: 196,
    fields: [
      { key: 'percent', label: 'Percentual LAL', type: 'select', options: ['1%', '1% - 2%', '3%', '5%', '10%'], defaultValue: '1%' },
      { key: 'seed', label: 'Base semente', type: 'text', placeholder: 'Ex.: Top 20% LTV compradores' },
      { key: 'country', label: 'Região / País', type: 'text', placeholder: 'Brasil' },
    ],
  },
  meta_ctwa: {
    kind: 'meta_ad_action', badgeTag: 'CTWA', accentTone: 'emerald', width: 272, height: 220,
    fields: [
      F.message('Saudação pré-preenchida'),
      { key: 'destination', label: 'Número / Linha WA', type: 'text', placeholder: '+55 ...' },
      F.budget(),
    ],
  },
  meta_ctd: {
    kind: 'meta_ad_action', badgeTag: 'CTD', accentTone: 'pink', width: 272, height: 220,
    fields: [
      F.message('Mensagem inicial Direct'),
      { key: 'profile', label: '@Perfil Instagram', type: 'text', placeholder: '@suamarca' },
      F.budget(),
    ],
  },
  meta_lead_ads: {
    kind: 'meta_ad_action', badgeTag: 'LEAD ADS', accentTone: 'blue', width: 272, height: 224,
    fields: [
      { key: 'formName', label: 'Nome do formulário', type: 'text', placeholder: 'Form Qualificação v1' },
      { key: 'formType', label: 'Tipo', type: 'select', options: ['Maior volume', 'Maior intenção', 'Rich Creative'], defaultValue: 'Maior intenção' },
      { key: 'questions', label: 'Qtd. perguntas extras', type: 'number', defaultValue: 2 },
    ],
  },
  meta_catalog_dpa: {
    kind: 'meta_ad_action', badgeTag: 'DPA', accentTone: 'blue', width: 272, height: 220,
    fields: [
      { key: 'catalogId', label: 'Nome / ID Catálogo', type: 'text', placeholder: 'Catálogo Principal' },
      { key: 'mode', label: 'Regra dinâmica', type: 'select', options: ['Viu e não comprou', 'Adicionou ao carrinho', 'Cross-sell / Upsell', 'Prospecção ampla'], defaultValue: 'Viu e não comprou' },
      F.budget(),
    ],
  },
  ig_feed_post: {
    kind: 'ig_visual', badgeTag: 'FEED', accentTone: 'pink', width: 252, height: 242,
    fields: [
      F.format(['Carrossel (7 slides)', 'Imagem única', 'Infográfico', 'Prova social']),
      F.keyword(),
      { key: 'goal', label: 'Meta do post', type: 'select', options: ['Salvamentos', 'Comentários', 'Cliques Bio', 'Direct'], defaultValue: 'Comentários' },
    ],
  },
  ig_reels: {
    kind: 'ig_visual', badgeTag: 'REELS', accentTone: 'pink', width: 214, height: 286,
    fields: [
      { key: 'hook', label: 'Gancho (3s iniciais)', type: 'text', placeholder: 'Frase de abertura do Reels...' },
      { key: 'durationSec', label: 'Duração', type: 'number', suffix: 's', defaultValue: 30 },
      F.keyword(),
    ],
  },
  ig_stories: {
    kind: 'ig_visual', badgeTag: 'STORIES', accentTone: 'pink', width: 214, height: 280,
    fields: [
      F.format(['Link Sticker', 'Enquete', 'Caixinha de perguntas', 'Sequência oferta']),
      F.keyword(),
      F.destUrl(),
    ],
  },
  ig_live: {
    kind: 'ig_visual', badgeTag: 'IG LIVE', accentTone: 'rose', width: 252, height: 236,
    fields: [
      { key: 'topic', label: 'Tema da Live', type: 'text', placeholder: 'Aula prática / Q&A' },
      { key: 'schedule', label: 'Dia / Horário', type: 'text', placeholder: 'Quinta · 20h' },
      F.keyword(),
    ],
  },
  ig_broadcast_channel: {
    kind: 'ig_visual', badgeTag: 'CANAL IG', accentTone: 'pink', width: 258, height: 216,
    fields: [
      { key: 'channelName', label: 'Nome do canal', type: 'text', placeholder: 'VIP Bastidores' },
      F.message('Áudio / aviso enviado'),
      F.destUrl(),
    ],
  },
  ig_comment_keyword: {
    kind: 'ig_signal', badgeTag: 'COMENT.', accentTone: 'pink', width: 252, height: 178,
    fields: [
      F.keyword(),
      { key: 'replyAction', label: 'Ação imediata', type: 'select', options: ['Enviar Direct', 'Responder comentário', 'Ambos + Tag CRM'], defaultValue: 'Ambos + Tag CRM' },
      F.active('Automação ativa'),
    ],
  },
  ig_new_follower: {
    kind: 'ig_signal', badgeTag: 'SEGUIDOR', accentTone: 'pink', width: 252, height: 178,
    fields: [
      { key: 'trigger', label: 'Evento', type: 'select', options: ['Novo seguidor', 'Visitou perfil', 'Tocou em link'], defaultValue: 'Novo seguidor' },
      F.message('Boas-vindas (opcional)'),
      F.active('Capturar no CRM'),
    ],
  },
  ig_save_share: {
    kind: 'ig_signal', badgeTag: 'SALVOU', accentTone: 'violet', width: 252, height: 178,
    fields: [
      { key: 'signal', label: 'Tipo de interação', type: 'select', options: ['Salvou post', 'Compartilhou', 'Reagiu Story'], defaultValue: 'Salvou post' },
      { key: 'scoreBonus', label: 'Pontos no Lead Score', type: 'number', suffix: 'pts', defaultValue: 15 },
    ],
  },
  ig_dm_manual: {
    kind: 'ig_signal', badgeTag: 'DM 1:1', accentTone: 'pink', width: 252, height: 184,
    fields: [
      F.owner('Social Seller / Dono'),
      F.sla(30),
      F.message('Script de abertura'),
    ],
  },

  // 2. Google Ads, YouTube & TikTok (15)
  google_search: {
    kind: 'google_search_card', badgeTag: 'SEARCH', accentTone: 'blue', width: 278, height: 220,
    fields: [
      F.keyword(),
      { key: 'matchType', label: 'Correspondência', type: 'select', options: ['Exata', 'Frase', 'Ampla'], defaultValue: 'Frase' },
      F.budget(),
      F.destUrl(),
    ],
  },
  google_pmax: {
    kind: 'google_search_card', badgeTag: 'PMAX', accentTone: 'amber', width: 278, height: 214,
    fields: [
      { key: 'goal', label: 'Meta PMax', type: 'select', options: ['ROAS Alvo', 'CPA Alvo', 'Maximizar Conversões'], defaultValue: 'ROAS Alvo' },
      { key: 'assetGroup', label: 'Grupo de recursos', type: 'text', placeholder: 'Oferta Principal' },
      F.budget(),
    ],
  },
  google_display: {
    kind: 'google_search_card', badgeTag: 'DISPLAY', accentTone: 'blue', width: 278, height: 214,
    fields: [
      F.audience('Ex.: Visitantes últimos 30d'),
      F.format(['Banner Responsivo', 'Remarketing Dinâmico', 'Canais / Apps']),
      F.budget(),
    ],
  },
  google_shopping: {
    kind: 'google_search_card', badgeTag: 'SHOPPING', accentTone: 'emerald', width: 278, height: 214,
    fields: [
      { key: 'feedName', label: 'Feed Merchant Center', type: 'text', placeholder: 'Feed Produtos BR' },
      { key: 'margin', label: 'ROAS mínimo alvo', type: 'number', suffix: 'x', defaultValue: 3 },
      F.budget(),
    ],
  },
  google_business_profile: {
    kind: 'google_search_card', badgeTag: 'MAPS', accentTone: 'blue', width: 278, height: 218,
    fields: [
      { key: 'location', label: 'Unidade / Cidade', type: 'text', placeholder: 'Ex.: São Paulo · Pinheiros' },
      { key: 'rating', label: 'Nota atual', type: 'number', suffix: '★', defaultValue: 4.9 },
      { key: 'action', label: 'Ação principal', type: 'select', options: ['WhatsApp', 'Ligar', 'Traçar rota', 'Site'], defaultValue: 'WhatsApp' },
    ],
  },
  youtube_instream: {
    kind: 'video_player', badgeTag: 'YT ADS', accentTone: 'red', width: 268, height: 226,
    fields: [
      F.format(['Pulável (5s)', 'Não-pulável (15s)', 'Discovery / In-Feed']),
      { key: 'hook', label: 'Gancho dos 5s', type: 'text', placeholder: 'Quebra de padrão inicial...' },
      F.budget(),
    ],
  },
  youtube_organic: {
    kind: 'video_player', badgeTag: 'YT LONGO', accentTone: 'red', width: 268, height: 222,
    fields: [
      { key: 'title', label: 'Título / Pauta', type: 'text', placeholder: 'Como resolver...' },
      { key: 'durationMin', label: 'Duração média', type: 'number', suffix: 'min', defaultValue: 12 },
      F.cta('Assistir mais'),
    ],
  },
  youtube_shorts: {
    kind: 'video_player', badgeTag: 'SHORTS', accentTone: 'red', width: 216, height: 276,
    fields: [
      { key: 'hook', label: 'Gancho (2s)', type: 'text', placeholder: 'Frase de impacto...' },
      { key: 'durationSec', label: 'Duração', type: 'number', suffix: 's', defaultValue: 45 },
      F.cta('Saiba mais'),
    ],
  },
  youtube_live: {
    kind: 'video_player', badgeTag: 'YT LIVE', accentTone: 'red', width: 268, height: 222,
    fields: [
      { key: 'topic', label: 'Tema da transmissão', type: 'text', placeholder: 'Masterclass ao vivo' },
      { key: 'schedule', label: 'Data / Hora', type: 'text', placeholder: 'Terça · 20h' },
      F.destUrl(),
    ],
  },
  tiktok_organic: {
    kind: 'video_player', badgeTag: 'TIKTOK', accentTone: 'slate', width: 216, height: 276,
    fields: [
      F.format(['Vídeo 9:16', 'TikTok Live', 'Carrossel foto']),
      { key: 'hook', label: 'Gancho (2s)', type: 'text', placeholder: 'POV / Segredo / Erro...' },
      F.keyword(),
    ],
  },
  tiktok_shop: {
    kind: 'video_player', badgeTag: 'TT SHOP', accentTone: 'slate', width: 216, height: 276,
    fields: [
      { key: 'product', label: 'Produto / Vitrine', type: 'text', placeholder: 'Kit Mais Vendido' },
      { key: 'commission', label: 'Comissão afiliado', type: 'number', suffix: '%', defaultValue: 15 },
      F.status(['Ativo', 'Em revisão', 'Pausado']),
    ],
  },
  spark_ads: {
    kind: 'video_player', badgeTag: 'SPARK', accentTone: 'violet', width: 244, height: 246,
    fields: [
      { key: 'creator', label: 'Criador / @Post', type: 'text', placeholder: '@criador' },
      F.budget(),
      F.cta('Comprar agora'),
    ],
  },
  pinterest_channel: {
    kind: 'video_player', badgeTag: 'PINTEREST', accentTone: 'rose', width: 244, height: 226,
    fields: [
      F.format(['Pin Padrão', 'Idea Pin', 'Shopping Pin', 'Ads']),
      F.keyword(),
      F.budget(),
    ],
  },
  kwai_channel: {
    kind: 'video_player', badgeTag: 'KWAI', accentTone: 'amber', width: 216, height: 266,
    fields: [
      F.format(['Kwai Ads', 'Orgânico 9:16', 'Live']),
      F.budget(),
      F.cta('Saiba mais'),
    ],
  },
  x_channel: {
    kind: 'video_player', badgeTag: 'X', accentTone: 'slate', width: 256, height: 214,
    fields: [
      F.format(['Thread orgânica', 'Post único', 'X Ads']),
      { key: 'topic', label: 'Assunto / Hook', type: 'text', placeholder: 'Gancho principal...' },
      F.budget(),
    ],
  },

  // 3. Outros Canais & Aquisição (20)
  linkedin_ads: {
    kind: 'channel_outbound', badgeTag: 'LINKEDIN', accentTone: 'blue', width: 266, height: 214,
    fields: [
      { key: 'role', label: 'Cargo / Decisor', type: 'text', placeholder: 'Ex.: CEO, Head Comercial' },
      F.format(['Sponsored Content', 'Message Ads', 'Lead Gen Form']),
      F.budget(),
    ],
  },
  linkedin_outreach: {
    kind: 'channel_outbound', badgeTag: 'INBOX B2B', accentTone: 'blue', width: 266, height: 206,
    fields: [
      { key: 'role', label: 'ICP / Cargo alvo', type: 'text', placeholder: 'Ex.: Donos de agência' },
      F.message('Abordagem inicial'),
      { key: 'dailyLimit', label: 'Limite convites/dia', type: 'number', defaultValue: 25 },
    ],
  },
  cold_call: {
    kind: 'channel_outbound', badgeTag: 'COLD CALL', accentTone: 'amber', width: 266, height: 206,
    fields: [
      F.owner('BDR / SDR'),
      { key: 'attempts', label: 'Máx. tentativas', type: 'number', defaultValue: 5 },
      F.message('Pitch dos 20 segundos'),
    ],
  },
  cold_email: {
    kind: 'channel_outbound', badgeTag: 'COLD MAIL', accentTone: 'indigo', width: 266, height: 206,
    fields: [
      { key: 'subject', label: 'Assunto', type: 'text', placeholder: 'Ideia rápida p/ {{empresa}}' },
      { key: 'steps', label: 'Passos na cadência', type: 'number', defaultValue: 4 },
      { key: 'dailyLimit', label: 'Envios / dia', type: 'number', defaultValue: 50 },
    ],
  },
  inbound_call: {
    kind: 'channel_outbound', badgeTag: '0800 / IN', accentTone: 'emerald', width: 266, height: 196,
    fields: [
      { key: 'phone', label: 'Linha / 0800', type: 'text', placeholder: '0800 ...' },
      F.owner('Fila atendimento'),
      F.sla(2),
    ],
  },
  live_chat_widget: {
    kind: 'channel_outbound', badgeTag: 'LIVE CHAT', accentTone: 'teal', width: 266, height: 196,
    fields: [
      { key: 'triggerPage', label: 'Página / Gatilho', type: 'text', placeholder: 'Ex.: Pricing após 15s' },
      F.message('Saudação automática'),
      F.sla(5),
    ],
  },
  telegram_channel: {
    kind: 'channel_comm_app', badgeTag: 'TELEGRAM', accentTone: 'sky', width: 260, height: 200,
    fields: [
      F.format(['Canal', 'Grupo VIP', 'Bot automático']),
      { key: 'handle', label: '@Canal ou Bot', type: 'text', placeholder: '@meucanal' },
      F.message('Mensagem / aviso'),
    ],
  },
  community_hub: {
    kind: 'channel_comm_app', badgeTag: 'COMUN.', accentTone: 'violet', width: 260, height: 200,
    fields: [
      F.platform(['Circle', 'Discord', 'Skool', 'Comunidade própria']),
      { key: 'space', label: 'Espaço / Ritual', type: 'text', placeholder: 'Boas-vindas + Desafio' },
      F.active('Onboarding ativo'),
    ],
  },
  wa_status: {
    kind: 'channel_comm_app', badgeTag: 'STATUS WA', accentTone: 'emerald', width: 260, height: 200,
    fields: [
      F.format(['Oferta relâmpago', 'Bastidores', 'Prova social', 'Enquete']),
      F.keyword(),
      F.message('Legenda / chamada'),
    ],
  },
  rcs_message: {
    kind: 'channel_comm_app', badgeTag: 'RCS', accentTone: 'sky', width: 260, height: 200,
    fields: [
      { key: 'sender', label: 'Remetente verificado', type: 'text', placeholder: 'Sua Marca' },
      F.message('Texto + card rico'),
      F.cta('Saiba mais'),
    ],
  },
  app_web_push: {
    kind: 'channel_comm_app', badgeTag: 'PUSH', accentTone: 'indigo', width: 260, height: 200,
    fields: [
      F.format(['App Mobile (iOS/Android)', 'Web Push (Navegador)']),
      { key: 'title', label: 'Título da notificação', type: 'text', placeholder: 'Seu benefício expira hoje!' },
      F.destUrl(),
    ],
  },
  app_store_install: {
    kind: 'channel_comm_app', badgeTag: 'APP STORE', accentTone: 'blue', width: 260, height: 200,
    fields: [
      F.platform(['Play Store + App Store', 'Apple App Store', 'Google Play']),
      { key: 'appName', label: 'Nome do app', type: 'text', placeholder: 'Meu App' },
      { key: 'cpiTarget', label: 'CPI alvo', type: 'number', suffix: 'R$', defaultValue: 0 },
    ],
  },
  podcast_guest: {
    kind: 'channel_partner_offline', badgeTag: 'PODCAST', accentTone: 'violet', width: 260, height: 196,
    fields: [
      { key: 'show', label: 'Nome do podcast', type: 'text', placeholder: 'Episódio / Host' },
      { key: 'coupon', label: 'Cupom / Link rastreável', type: 'text', placeholder: 'POD20' },
    ],
  },
  pr_media: {
    kind: 'channel_partner_offline', badgeTag: 'PR / MÍDIA', accentTone: 'slate', width: 260, height: 196,
    fields: [
      { key: 'outlet', label: 'Veículo / Portal', type: 'text', placeholder: 'Ex.: Exame, G1, UOL' },
      F.destUrl(),
    ],
  },
  referral_program: {
    kind: 'channel_partner_offline', badgeTag: 'REFERRAL', accentTone: 'emerald', width: 260, height: 204,
    fields: [
      { key: 'reward', label: 'Recompensa', type: 'text', placeholder: 'Ex.: R$ 50 ou 1 mês grátis' },
      { key: 'twoSided', label: 'Bônus p/ quem indica e indicado', type: 'boolean', defaultValue: true },
    ],
  },
  loyalty_cashback: {
    kind: 'channel_partner_offline', badgeTag: 'CASHBACK', accentTone: 'amber', width: 260, height: 204,
    fields: [
      { key: 'percent', label: '% Cashback / Pontos', type: 'number', suffix: '%', defaultValue: 10 },
      { key: 'expiryDays', label: 'Validade', type: 'number', suffix: 'dias', defaultValue: 30 },
    ],
  },
  comarketing_partner: {
    kind: 'channel_partner_offline', badgeTag: 'COLLAB', accentTone: 'teal', width: 260, height: 196,
    fields: [
      { key: 'partner', label: 'Marca parceira', type: 'text', placeholder: 'Ex.: Empresa X' },
      { key: 'format', label: 'Formato', type: 'select', options: ['Troca de base', 'Live conjunta', 'Cupom cruzado', 'Bundle'], defaultValue: 'Live conjunta' },
    ],
  },
  offline_event: {
    kind: 'channel_partner_offline', badgeTag: 'EVENTO', accentTone: 'amber', width: 260, height: 196,
    fields: [
      { key: 'eventName', label: 'Nome / Cidade', type: 'text', placeholder: 'Feira SP · Estande 12' },
      { key: 'capture', label: 'Captura', type: 'select', options: ['QR Code', 'Crachá / Scanner', 'Lista VIP', 'WhatsApp'], defaultValue: 'QR Code' },
    ],
  },
  offline_media: {
    kind: 'channel_partner_offline', badgeTag: 'OFFLINE', accentTone: 'slate', width: 260, height: 196,
    fields: [
      F.format(['Outdoor / Busdoor', 'Panfleto / Mala direta', 'Rádio / TV', 'Revista / Jornal']),
      { key: 'region', label: 'Praça / Bairro', type: 'text', placeholder: 'Ex.: Zona Sul SP' },
    ],
  },
  marketplace_channel: {
    kind: 'channel_partner_offline', badgeTag: 'MKTPLACE', accentTone: 'amber', width: 260, height: 196,
    fields: [
      F.platform(['Mercado Livre', 'Shopee', 'Amazon', 'iFood', 'Magalu']),
      { key: 'feePercent', label: 'Taxa média', type: 'number', suffix: '%', defaultValue: 16 },
    ],
  },

  // 4. Rastreamento, Dados & Atribuição (10)
  pixel_browser_event: {
    kind: 'tracking_signal', badgeTag: 'PIXEL', accentTone: 'indigo', width: 264, height: 188,
    fields: [
      { key: 'eventName', label: 'Evento browser', type: 'select', options: ['PageView', 'ViewContent', 'Lead', 'InitiateCheckout', 'AddPaymentInfo', 'Purchase'], defaultValue: 'Lead' },
      F.platform(['Meta Pixel', 'Google Tag', 'TikTok Pixel', 'GA4']),
      F.active('Disparando'),
    ],
  },
  capi_server_event: {
    kind: 'tracking_signal', badgeTag: 'CAPI', accentTone: 'indigo', width: 264, height: 188,
    fields: [
      { key: 'eventName', label: 'Evento server-side', type: 'select', options: ['Lead', 'Contact', 'InitiateCheckout', 'Purchase', 'Subscribe'], defaultValue: 'Purchase' },
      F.platform(['Meta CAPI', 'Google Enhanced Conv.', 'TikTok Events API', 'GTM Server']),
      F.active('Deduplicação event_id'),
    ],
  },
  utm_shortlink: {
    kind: 'tracking_signal', badgeTag: 'UTM', accentTone: 'sky', width: 264, height: 196,
    fields: [
      { key: 'utmSource', label: 'utm_source', type: 'text', placeholder: 'meta / google / wa' },
      { key: 'utmMedium', label: 'utm_medium', type: 'text', placeholder: 'cpc / reels / blast' },
      { key: 'utmCampaign', label: 'utm_campaign', type: 'text', placeholder: 'oferta-principal' },
    ],
  },
  lgpd_consent: {
    kind: 'tracking_signal', badgeTag: 'LGPD', accentTone: 'teal', width: 264, height: 184,
    fields: [
      { key: 'policy', label: 'Base legal', type: 'select', options: ['Consentimento explícito', 'Legítimo interesse', 'Execução de contrato'], defaultValue: 'Consentimento explícito' },
      F.active('Bloquear cookies sem aceite'),
    ],
  },
  page_engagement_event: {
    kind: 'tracking_signal', badgeTag: 'ENGAJ.', accentTone: 'sky', width: 264, height: 184,
    fields: [
      { key: 'scrollPct', label: 'Scroll mínimo', type: 'number', suffix: '%', defaultValue: 50 },
      { key: 'minSeconds', label: 'Tempo na página', type: 'number', suffix: 's', defaultValue: 30 },
    ],
  },
  cta_click_event: {
    kind: 'tracking_signal', badgeTag: 'CTA', accentTone: 'blue', width: 264, height: 184,
    fields: [
      { key: 'element', label: 'Botão / Seletor', type: 'text', placeholder: 'Ex.: Quero comprar' },
      F.destUrl(),
    ],
  },
  suppression_list: {
    kind: 'tracking_signal', badgeTag: 'SUPRESS.', accentTone: 'red', width: 264, height: 184,
    fields: [
      { key: 'reason', label: 'Motivo de bloqueio', type: 'select', options: ['Pediu SAIR (LGPD)', 'Blacklist / Fraude', 'Reclamação spam', 'Cliente já comprou'], defaultValue: 'Pediu SAIR (LGPD)' },
      F.active('Bloqueio global ativo'),
    ],
  },
  data_enrichment: {
    kind: 'tracking_signal', badgeTag: 'ENRICH', accentTone: 'violet', width: 264, height: 184,
    fields: [
      { key: 'checks', label: 'Validações', type: 'select', options: ['WhatsApp + E-mail', 'CPF / CNPJ', 'Empresa / Cargo B2B', 'Tudo acima'], defaultValue: 'WhatsApp + E-mail' },
      F.active('Descartar inválidos'),
    ],
  },
  profile_dedupe: {
    kind: 'tracking_signal', badgeTag: 'DEDUPE', accentTone: 'teal', width: 264, height: 184,
    fields: [
      { key: 'matchKey', label: 'Chave única', type: 'select', options: ['E-mail + Telefone', 'Telefone', 'E-mail', 'CPF / CNPJ'], defaultValue: 'E-mail + Telefone' },
      F.active('Mesclar histórico e LTV'),
    ],
  },
  heatmap_replay: {
    kind: 'tracking_signal', badgeTag: 'HEATMAP', accentTone: 'amber', width: 264, height: 184,
    fields: [
      F.platform(['Microsoft Clarity', 'Hotjar', 'PostHog', 'VWO']),
      { key: 'samplePct', label: 'Amostragem sessões', type: 'number', suffix: '%', defaultValue: 100 },
    ],
  },

  // 5. Páginas, Experiência & Conversão (16)
  home_page: { kind: 'page_browser', badgeTag: 'HOME', accentTone: 'slate', width: 242, height: 246, fields: [F.destUrl(), F.cta(), { key: 'goal', label: 'Foco principal', type: 'text', placeholder: 'Ex.: Levar p/ simulador' }] },
  category_page: { kind: 'page_browser', badgeTag: 'VITRINE', accentTone: 'slate', width: 242, height: 246, fields: [F.destUrl(), { key: 'itemsCount', label: 'Qtd. itens/categorias', type: 'number', defaultValue: 12 }, F.cta('Comprar agora')] },
  product_pdp: { kind: 'page_browser', badgeTag: 'PDP', accentTone: 'blue', width: 242, height: 252, fields: [F.destUrl(), { key: 'price', label: 'Preço exibido', type: 'number', suffix: 'R$', defaultValue: 0 }, F.cta('Comprar agora')] },
  interactive_simulator: { kind: 'page_browser', badgeTag: 'SIMULADOR', accentTone: 'indigo', width: 248, height: 256, fields: [{ key: 'steps', label: 'Etapas da simulação', type: 'number', defaultValue: 3 }, { key: 'asksContact', label: 'Pede contato antes do preço', type: 'boolean', defaultValue: true }, F.destUrl()] },
  pricing_table: { kind: 'page_browser', badgeTag: 'PLANOS', accentTone: 'emerald', width: 248, height: 252, fields: [{ key: 'plansCount', label: 'Qtd. planos', type: 'number', defaultValue: 3 }, { key: 'highlightPlan', label: 'Plano destaque', type: 'text', placeholder: 'Mais escolhido' }, F.destUrl()] },
  faq_proof_page: { kind: 'page_browser', badgeTag: 'FAQ/PROVA', accentTone: 'teal', width: 242, height: 246, fields: [{ key: 'objection', label: 'Principal objeção quebrada', type: 'text', placeholder: 'Fidelidade / preço / prazo' }, F.destUrl()] },
  case_study_page: { kind: 'page_browser', badgeTag: 'CASE', accentTone: 'indigo', width: 242, height: 246, fields: [{ key: 'result', label: 'Resultado destaque', type: 'text', placeholder: '+184% em 90 dias' }, F.destUrl()] },
  waitlist_page: { kind: 'page_browser', badgeTag: 'WAITLIST', accentTone: 'amber', width: 242, height: 246, fields: [{ key: 'launchDate', label: 'Previsão de abertura', type: 'text', placeholder: 'Próxima segunda' }, F.destUrl()] },
  preorder_reserve: { kind: 'page_browser', badgeTag: 'PRÉ-VENDA', accentTone: 'emerald', width: 242, height: 246, fields: [{ key: 'deposit', label: 'Valor do sinal', type: 'number', suffix: 'R$', defaultValue: 0 }, F.destUrl()] },
  lead_magnet_download: { kind: 'page_browser', badgeTag: 'ISCA', accentTone: 'sky', width: 242, height: 246, fields: [F.format(['PDF / E-book', 'Planilha', 'Template', 'Checklist', 'Mini-aula']), F.destUrl()] },
  promo_wheel_page: { kind: 'page_browser', badgeTag: 'ROLETA', accentTone: 'rose', width: 242, height: 246, fields: [{ key: 'discount', label: 'Desconto / Oferta', type: 'text', placeholder: 'Até 20% OFF' }, F.destUrl()] },
  popup_exit_intent: { kind: 'page_browser', badgeTag: 'EXIT POP', accentTone: 'amber', width: 242, height: 242, fields: [{ key: 'offer', label: 'Gancho de saída', type: 'text', placeholder: 'Espere! 10% OFF agora' }, F.active('Ativo no desktop/mobile')] },
  multistep_form: { kind: 'page_browser', badgeTag: 'TYPEFORM', accentTone: 'violet', width: 242, height: 250, fields: [{ key: 'steps', label: 'Total de perguntas', type: 'number', defaultValue: 6 }, F.destUrl()] },
  offboarding_page: { kind: 'page_browser', badgeTag: 'OFFBOARD', accentTone: 'rose', width: 242, height: 246, fields: [{ key: 'saveOffer', label: 'Oferta de retenção', type: 'text', placeholder: 'Pausar 30d ou 40% OFF' }, F.destUrl()] },
  affiliate_portal: { kind: 'page_browser', badgeTag: 'AFILIADO', accentTone: 'teal', width: 242, height: 246, fields: [{ key: 'commissionPct', label: 'Comissão padrão', type: 'number', suffix: '%', defaultValue: 30 }, F.destUrl()] },
  blog_article: { kind: 'page_browser', badgeTag: 'ARTIGO', accentTone: 'slate', width: 242, height: 246, fields: [F.keyword(), F.destUrl()] },

  // 6. E-commerce, Logística & Produto Físico (11)
  ecom_view_item: { kind: 'ecom_logistics', badgeTag: 'VIEW ITEM', accentTone: 'blue', width: 258, height: 186, fields: [{ key: 'sku', label: 'Produto / SKU', type: 'text', placeholder: 'SKU-001' }, { key: 'price', label: 'Preço', type: 'number', suffix: 'R$', defaultValue: 0 }] },
  ecom_wishlist: { kind: 'ecom_logistics', badgeTag: 'WISHLIST', accentTone: 'rose', width: 258, height: 186, fields: [{ key: 'sku', label: 'Produto desejado', type: 'text', placeholder: 'Ex.: Reposição estoque' }, F.active('Avisar quando voltar')] },
  ecom_coupon_shipping: { kind: 'ecom_logistics', badgeTag: 'FRETE', accentTone: 'amber', width: 258, height: 186, fields: [{ key: 'coupon', label: 'Cupom', type: 'text', placeholder: 'FRETEGRATIS' }, { key: 'freeMin', label: 'Frete grátis acima de', type: 'number', suffix: 'R$', defaultValue: 199 }] },
  ecom_cart_recovery: { kind: 'ecom_logistics', badgeTag: 'RESGATE', accentTone: 'amber', width: 258, height: 192, fields: [F.sla(30), { key: 'touches', label: 'Qtd. toques', type: 'number', defaultValue: 3 }, { key: 'discount', label: 'Incentivo', type: 'text', placeholder: '5% OFF no Pix' }] },
  ecom_order_picking: { kind: 'ecom_logistics', badgeTag: 'SEPARAÇÃO', accentTone: 'indigo', width: 258, height: 184, fields: [{ key: 'warehouse', label: 'Centro / Loja', type: 'text', placeholder: 'CD Principal' }, F.sla(120)] },
  ecom_nfe_issued: { kind: 'ecom_logistics', badgeTag: 'NF-E', accentTone: 'teal', width: 258, height: 184, fields: [{ key: 'erp', label: 'Emissor / ERP', type: 'select', options: ['Bling', 'Tiny', 'Omie', 'Conta Azul', 'Outro'], defaultValue: 'Bling' }, F.active('Enviar XML/PDF ao cliente')] },
  ecom_shipped_tracking: { kind: 'ecom_logistics', badgeTag: 'RASTREIO', accentTone: 'sky', width: 258, height: 192, fields: [{ key: 'carrier', label: 'Transportadora', type: 'select', options: ['Correios', 'Jadlog', 'Melhor Envio', 'Loggi', 'Própria'], defaultValue: 'Correios' }, { key: 'trackingCode', label: 'Código exemplo', type: 'text', placeholder: 'BR123456789' }] },
  ecom_delivery_issue: { kind: 'ecom_logistics', badgeTag: 'ATRASO', accentTone: 'red', width: 258, height: 186, fields: [{ key: 'issueType', label: 'Ocorrência', type: 'select', options: ['Atraso transportadora', 'Destinatário ausente', 'Endereço incorreto', 'Extravio'], defaultValue: 'Atraso transportadora' }, F.owner('Time Logística')] },
  ecom_delivered: { kind: 'ecom_logistics', badgeTag: 'ENTREGUE', accentTone: 'emerald', width: 258, height: 186, fields: [{ key: 'nextAction', label: 'Próximo gatilho', type: 'select', options: ['Onboarding + Uso', 'Pedir avaliação', 'Oferta recompra D+30'], defaultValue: 'Pedir avaliação' }, F.active('Confirmado via transportadora')] },
  ecom_return_exchange: { kind: 'ecom_logistics', badgeTag: 'TROCA', accentTone: 'amber', width: 258, height: 186, fields: [{ key: 'reason', label: 'Motivo principal', type: 'text', placeholder: 'Tamanho / Defeito / Desistiu' }, { key: 'reverseCode', label: 'Prazo logística reversa', type: 'number', suffix: 'dias', defaultValue: 7 }] },
  ecom_reorder: { kind: 'ecom_logistics', badgeTag: 'RECOMPRA', accentTone: 'emerald', width: 258, height: 186, fields: [{ key: 'cycleDays', label: 'Ciclo de reposição', type: 'number', suffix: 'dias', defaultValue: 30 }, { key: 'discount', label: 'Desconto recorrência', type: 'number', suffix: '%', defaultValue: 10 }] },

  // 7. Pagamento, Financeiro & SaaS / Assinatura (18)
  saas_trial_started: { kind: 'saas_lifecycle', badgeTag: 'TRIAL', accentTone: 'sky', width: 262, height: 190, fields: [{ key: 'trialDays', label: 'Duração trial', type: 'number', suffix: 'dias', defaultValue: 7 }, { key: 'requiresCard', label: 'Exige cartão no cadastro', type: 'boolean', defaultValue: false }] },
  saas_trial_expiring: { kind: 'saas_lifecycle', badgeTag: 'EXPIRA', accentTone: 'amber', width: 262, height: 190, fields: [{ key: 'hoursLeft', label: 'Aviso antes de vencer', type: 'number', suffix: 'h', defaultValue: 48 }, F.message('Oferta de ativação')] },
  saas_activation: { kind: 'saas_lifecycle', badgeTag: 'AHA!', accentTone: 'emerald', width: 262, height: 190, fields: [{ key: 'milestone', label: 'Evento de ativação', type: 'text', placeholder: 'Ex.: Criou 1º funil' }, { key: 'targetHours', label: 'Meta de tempo', type: 'number', suffix: 'h', defaultValue: 24 }] },
  saas_paywall_limit: { kind: 'saas_lifecycle', badgeTag: 'PAYWALL', accentTone: 'violet', width: 262, height: 190, fields: [{ key: 'limitName', label: 'Limite atingido', type: 'text', placeholder: 'Ex.: 500 leads/mês' }, { key: 'targetPlan', label: 'Plano sugerido', type: 'text', placeholder: 'Plano Pro' }] },
  saas_plan_upgrade: { kind: 'saas_lifecycle', badgeTag: 'UPGRADE', accentTone: 'emerald', width: 262, height: 190, fields: [{ key: 'targetPlan', label: 'Novo plano', type: 'text', placeholder: 'Pro / Enterprise' }, { key: 'deltaMrr', label: 'Incremento MRR', type: 'number', suffix: 'R$', defaultValue: 0 }] },
  payment_installments: { kind: 'billing_risk', badgeTag: 'PARCELAS', accentTone: 'teal', width: 260, height: 186, fields: [{ key: 'maxInstallments', label: 'Até quantas vezes', type: 'number', suffix: 'x', defaultValue: 12 }, { key: 'interestFree', label: 'Sem juros', type: 'boolean', defaultValue: false }] },
  boleto_status: { kind: 'billing_risk', badgeTag: 'BOLETO', accentTone: 'amber', width: 260, height: 186, fields: [{ key: 'dueDays', label: 'Vencimento', type: 'number', suffix: 'dias', defaultValue: 3 }, { key: 'reminder', label: 'Lembrete vencimento', type: 'select', options: ['D-1 e No dia', 'Apenas no dia', 'D+1 atrasado'], defaultValue: 'D-1 e No dia' }] },
  payment_link_sent: { kind: 'billing_risk', badgeTag: 'LINK PGTO', accentTone: 'emerald', width: 260, height: 186, fields: [F.platform(['Stripe', 'Hotmart', 'Kiwify', 'Mercado Pago', 'Asaas', 'Pagar.me']), F.sla(60)] },
  dunning_retry: { kind: 'billing_risk', badgeTag: 'DUNNING', accentTone: 'amber', width: 260, height: 186, fields: [{ key: 'retries', label: 'Tentativas automáticas', type: 'number', defaultValue: 4 }, { key: 'intervalDays', label: 'Intervalo', type: 'number', suffix: 'dias', defaultValue: 2 }] },
  churn_request: { kind: 'billing_risk', badgeTag: 'CANCEL.', accentTone: 'rose', width: 260, height: 186, fields: [{ key: 'saveAction', label: 'Oferta retenção', type: 'select', options: ['Pausa 30d', 'Desconto 30%', 'Downgrade', 'Call CS'], defaultValue: 'Call CS' }, F.owner('Time Retenção')] },
  churn_confirmed: { kind: 'billing_risk', badgeTag: 'CHURN', accentTone: 'red', width: 260, height: 186, fields: [{ key: 'reason', label: 'Motivo principal', type: 'select', options: ['Preço', 'Não usou', 'Concorrente', 'Suporte', 'Financeiro'], defaultValue: 'Não usou' }, { key: 'winbackDays', label: 'Reativar após', type: 'number', suffix: 'dias', defaultValue: 60 }] },
  customer_winback: { kind: 'billing_risk', badgeTag: 'WIN-BACK', accentTone: 'emerald', width: 260, height: 186, fields: [{ key: 'incentive', label: 'Oferta de retorno', type: 'text', placeholder: '50% OFF 1º mês' }, { key: 'inactiveDays', label: 'Ex-clientes há', type: 'number', suffix: 'dias', defaultValue: 90 }] },
  chargeback_dispute: { kind: 'billing_risk', badgeTag: 'DISPUTA', accentTone: 'red', width: 260, height: 186, fields: [{ key: 'deadlineDays', label: 'Prazo defesa', type: 'number', suffix: 'dias', defaultValue: 7 }, F.owner('Financeiro')] },
  antifraud_review: { kind: 'billing_risk', badgeTag: 'ANTIFRAUDE', accentTone: 'amber', width: 260, height: 186, fields: [{ key: 'provider', label: 'Análise', type: 'select', options: ['ClearSale', 'Konduto', 'Gateway nativo', 'Manual'], defaultValue: 'Gateway nativo' }, F.sla(180)] },
  partial_payment: { kind: 'billing_risk', badgeTag: 'ENTRADA', accentTone: 'teal', width: 260, height: 186, fields: [{ key: 'entryPct', label: 'Percentual entrada', type: 'number', suffix: '%', defaultValue: 30 }, { key: 'balanceParts', label: 'Parcelas saldo', type: 'number', defaultValue: 3 }] },
  commission_released: { kind: 'billing_risk', badgeTag: 'COMISSÃO', accentTone: 'emerald', width: 260, height: 186, fields: [{ key: 'percent', label: 'Taxa comissão', type: 'number', suffix: '%', defaultValue: 10 }, { key: 'releaseDays', label: 'Liberação após', type: 'number', suffix: 'dias', defaultValue: 30 }] },
  contract_signed_kyc: { kind: 'billing_risk', badgeTag: 'KYC / DOC', accentTone: 'emerald', width: 260, height: 186, fields: [F.platform(['Clicksign', 'DocuSign', 'ZapSign', 'Autentique']), F.active('KYC validado')] },
  b2b_invoice: { kind: 'billing_risk', badgeTag: 'FATURA B2B', accentTone: 'indigo', width: 260, height: 186, fields: [{ key: 'netDays', label: 'Prazo faturamento', type: 'select', options: ['À vista', 'Net 7', 'Net 15', 'Net 30', 'Net 45'], defaultValue: 'Net 15' }, F.active('NF emitida')] },

  // 8. E-mail Marketing (8)
  email_delivered: { kind: 'email_event', badgeTag: 'ENTREGUE', accentTone: 'teal', width: 256, height: 176, fields: [{ key: 'subject', label: 'Assunto referência', type: 'text', placeholder: 'Ex.: Sua aula está no ar' }, { key: 'list', label: 'Lista / Tag', type: 'text', placeholder: 'Leads Ativos' }] },
  email_opened: { kind: 'email_event', badgeTag: 'ABERTO', accentTone: 'blue', width: 256, height: 176, fields: [{ key: 'subject', label: 'Assunto vencedor', type: 'text', placeholder: 'Abertura alta' }, { key: 'targetRate', label: 'Meta abertura', type: 'number', suffix: '%', defaultValue: 30 }] },
  email_clicked: { kind: 'email_event', badgeTag: 'CLIQUE', accentTone: 'indigo', width: 256, height: 176, fields: [{ key: 'ctaUrl', label: 'Link clicado', type: 'text', placeholder: 'https://...' }, { key: 'targetCtr', label: 'Meta CTR', type: 'number', suffix: '%', defaultValue: 4 }] },
  email_replied: { kind: 'email_event', badgeTag: 'RESPOSTA', accentTone: 'emerald', width: 256, height: 176, fields: [F.owner('Atendimento / SDR'), F.sla(60)] },
  email_bounce: { kind: 'email_event', badgeTag: 'BOUNCE', accentTone: 'amber', width: 256, height: 176, fields: [{ key: 'bounceType', label: 'Tipo', type: 'select', options: ['Soft Bounce', 'Hard Bounce', 'Ambos'], defaultValue: 'Hard Bounce' }, F.active('Limpar da base após 3x')] },
  email_spam_unsub: { kind: 'email_event', badgeTag: 'SPAM/SAIR', accentTone: 'red', width: 256, height: 176, fields: [{ key: 'action', label: 'Regra compliance', type: 'select', options: ['Supressão imediata', 'Alerta entregabilidade', 'Ambos'], defaultValue: 'Ambos' }, F.active('Bloquear reenvios')] },
  email_double_optin: { kind: 'email_event', badgeTag: 'OPT-IN x2', accentTone: 'teal', width: 256, height: 176, fields: [{ key: 'expireHours', label: 'Validade link', type: 'number', suffix: 'h', defaultValue: 48 }, F.destUrl()] },
  email_newsletter: { kind: 'email_event', badgeTag: 'NEWS', accentTone: 'indigo', width: 256, height: 178, fields: [{ key: 'cadence', label: 'Frequência', type: 'select', options: ['Diária', 'Semanal', 'Quinzenal', 'Mensal'], defaultValue: 'Semanal' }, { key: 'sender', label: 'Remetente', type: 'text', placeholder: 'nome@marca.com' }] },

  // 9. Comercial, Atendimento & High-Ticket (13)
  lead_round_robin: { kind: 'sales_pipeline', badgeTag: 'ROLETA', accentTone: 'indigo', width: 262, height: 184, fields: [{ key: 'team', label: 'Time / Fila', type: 'text', placeholder: 'SDRs · Turno Manhã' }, { key: 'rule', label: 'Critério', type: 'select', options: ['Round-Robin igualitário', 'Por disponibilidade', 'Por ticket / score'], defaultValue: 'Round-Robin igualitário' }] },
  booking_confirmed: { kind: 'sales_pipeline', badgeTag: 'CONFIRM.', accentTone: 'emerald', width: 262, height: 184, fields: [{ key: 'reminders', label: 'Lembretes', type: 'select', options: ['D-1, 3h e 15min', 'D-1 e 1h', '1h antes'], defaultValue: 'D-1, 3h e 15min' }, F.owner('Closer')] },
  booking_rescheduled: { kind: 'sales_pipeline', badgeTag: 'REAGEND.', accentTone: 'amber', width: 262, height: 184, fields: [{ key: 'maxReschedules', label: 'Máx. reagendamentos', type: 'number', defaultValue: 2 }, F.owner('SDR')] },
  call_no_answer: { kind: 'sales_pipeline', badgeTag: 'NÃO ATEND.', accentTone: 'amber', width: 262, height: 184, fields: [{ key: 'nextTryHours', label: 'Retentar em', type: 'number', suffix: 'h', defaultValue: 4 }, { key: 'fallback', label: 'Fallback', type: 'select', options: ['WhatsApp', 'SMS', 'E-mail'], defaultValue: 'WhatsApp' }] },
  social_seller_qualify: { kind: 'sales_pipeline', badgeTag: 'SOC. SELL', accentTone: 'violet', width: 262, height: 184, fields: [F.owner('Social Seller'), F.sla(20), F.message('Pergunta filtro')] },
  technical_demo: { kind: 'sales_pipeline', badgeTag: 'DEMO', accentTone: 'blue', width: 262, height: 184, fields: [{ key: 'durationMin', label: 'Duração call', type: 'number', suffix: 'min', defaultValue: 30 }, F.owner('Especialista / SE')] },
  free_diagnosis: { kind: 'sales_pipeline', badgeTag: 'DIAGNÓST.', accentTone: 'teal', width: 262, height: 184, fields: [{ key: 'deliverable', label: 'Entregável', type: 'text', placeholder: 'Plano de ação 1 página' }, { key: 'durationMin', label: 'Duração', type: 'number', suffix: 'min', defaultValue: 25 }] },
  credit_approval: { kind: 'sales_pipeline', badgeTag: 'CRÉDITO', accentTone: 'emerald', width: 262, height: 184, fields: [{ key: 'partner', label: 'Banco / Financ.', type: 'text', placeholder: 'Análise interna / Parceiro' }, F.sla(240)] },
  negotiation_counter: { kind: 'sales_pipeline', badgeTag: 'NEGOCIAÇ.', accentTone: 'amber', width: 262, height: 184, fields: [{ key: 'maxDiscountPct', label: 'Teto desconto', type: 'number', suffix: '%', defaultValue: 15 }, F.owner('Closer / Gestor')] },
  sales_handoff: { kind: 'sales_pipeline', badgeTag: 'HANDOFF', accentTone: 'indigo', width: 262, height: 184, fields: [{ key: 'fromTo', label: 'Fluxo', type: 'select', options: ['SDR → Closer', 'Vendas → CS', 'IA → Humano', 'Suporte → Gerência'], defaultValue: 'SDR → Closer' }, F.active('Exigir resumo do lead')] },
  support_ticket_open: { kind: 'sales_pipeline', badgeTag: 'TICKET', accentTone: 'sky', width: 262, height: 184, fields: [{ key: 'priority', label: 'Prioridade', type: 'select', options: ['Baixa', 'Normal', 'Alta', 'Crítica'], defaultValue: 'Normal' }, F.sla(60)] },
  support_escalation: { kind: 'sales_pipeline', badgeTag: 'NÍVEL 2', accentTone: 'rose', width: 262, height: 184, fields: [F.owner('Coordenador / N2'), F.sla(15), { key: 'reason', label: 'Critério', type: 'text', placeholder: 'Risco jurídico / VIP' }] },
  loss_reason_tagged: { kind: 'sales_pipeline', badgeTag: 'PERDA', accentTone: 'slate', width: 262, height: 184, fields: [{ key: 'reason', label: 'Motivo', type: 'select', options: ['Preço / Orçamento', 'Sem resposta', 'Timing / Depois', 'Concorrente', 'Sem fit'], defaultValue: 'Preço / Orçamento' }, { key: 'recycleDays', label: 'Reciclar após', type: 'number', suffix: 'dias', defaultValue: 90 }] },

  // 10. Pós-Venda, Retenção, CS & Prova Social (9)
  cs_welcome_kickoff: { kind: 'cs_experience', badgeTag: 'KICKOFF', accentTone: 'emerald', width: 258, height: 186, fields: [F.owner('Analista CS'), F.sla(1440), { key: 'checklist', label: 'Primeira entrega', type: 'text', placeholder: 'Acesso + reunião inicial' }] },
  cs_checkin: { kind: 'cs_experience', badgeTag: 'CHECK-IN', accentTone: 'teal', width: 258, height: 186, fields: [{ key: 'milestone', label: 'Marco', type: 'select', options: ['D+7', 'D+15', 'D+30', 'D+60', 'D+90'], defaultValue: 'D+30' }, F.owner('CS')] },
  cs_nps_survey: { kind: 'cs_experience', badgeTag: 'NPS', accentTone: 'amber', width: 258, height: 192, fields: [{ key: 'targetScore', label: 'Meta NPS', type: 'number', defaultValue: 75 }, { key: 'detractorAction', label: 'Se nota ≤ 6', type: 'select', options: ['Abrir ticket urgente', 'Call gerente CS', 'Tag risco churn'], defaultValue: 'Abrir ticket urgente' }] },
  cs_review_request: { kind: 'cs_experience', badgeTag: 'AVALIAÇÃO', accentTone: 'emerald', width: 258, height: 186, fields: [F.platform(['Google Maps', 'Trustpilot', 'Reclame Aqui', 'App Store']), F.destUrl()] },
  cs_testimonial_ugc: { kind: 'cs_experience', badgeTag: 'UGC / CASE', accentTone: 'pink', width: 258, height: 186, fields: [F.format(['Vídeo curto', 'Print resultado', 'Áudio', 'Estudo de caso']), { key: 'incentive', label: 'Incentivo (opcional)', type: 'text', placeholder: 'Bônus / cupom' }] },
  cs_churn_risk_alert: { kind: 'cs_experience', badgeTag: 'RISCO', accentTone: 'rose', width: 258, height: 186, fields: [{ key: 'healthThreshold', label: 'Health Score abaixo de', type: 'number', defaultValue: 40 }, F.owner('CS / Retenção')] },
  cs_completion_cert: { kind: 'cs_experience', badgeTag: 'CERTIF.', accentTone: 'emerald', width: 258, height: 186, fields: [{ key: 'triggerPct', label: 'Progresso exigido', type: 'number', suffix: '%', defaultValue: 100 }, F.active('Oferecer próximo nível')] },
  cs_annual_renewal: { kind: 'cs_experience', badgeTag: 'RENOVAÇÃO', accentTone: 'teal', width: 258, height: 186, fields: [{ key: 'advanceDays', label: 'Iniciar antes', type: 'number', suffix: 'dias', defaultValue: 45 }, { key: 'bonus', label: 'Incentivo anual', type: 'text', placeholder: '2 meses off' }] },
  cs_reactive_support: { kind: 'cs_experience', badgeTag: 'PÓS-VENDA', accentTone: 'blue', width: 258, height: 186, fields: [F.owner('Suporte'), F.sla(60), { key: 'channel', label: 'Canal', type: 'select', options: ['WhatsApp', 'E-mail', 'Chat', 'Ticket'], defaultValue: 'WhatsApp' }] },

  // 11. IA, Agentes & Automação Avançada (13)
  ai_chat_agent: { kind: 'ai_flow_node', badgeTag: 'AGENTE IA', accentTone: 'violet', width: 266, height: 204, fields: [{ key: 'role', label: 'Papel', type: 'select', options: ['SDR Qualificação', 'Atendimento / Suporte', 'Fechamento / FAQ', 'Agendamento'], defaultValue: 'SDR Qualificação' }, F.message('Instrução / Objetivo'), F.active('Passar p/ humano se dúvida')] },
  ai_voice_agent: { kind: 'ai_flow_node', badgeTag: 'VOZ IA', accentTone: 'violet', width: 266, height: 204, fields: [{ key: 'goal', label: 'Objetivo ligação', type: 'select', options: ['Confirmar call', 'Resgate abandono', 'Qualificar lead', 'Cobrança gentil'], defaultValue: 'Confirmar call' }, { key: 'maxSec', label: 'Duração máx.', type: 'number', suffix: 's', defaultValue: 180 }] },
  ai_audio_transcript: { kind: 'ai_flow_node', badgeTag: 'TRANSCR.', accentTone: 'indigo', width: 266, height: 192, fields: [{ key: 'source', label: 'Fonte', type: 'select', options: ['Áudio WhatsApp', 'Gravação call', 'Reunião Meet/Zoom'], defaultValue: 'Áudio WhatsApp' }, F.active('Gerar resumo + objeções')] },
  ai_intent_sentiment: { kind: 'ai_flow_node', badgeTag: 'SENTIM.', accentTone: 'violet', width: 266, height: 192, fields: [{ key: 'buckets', label: 'Classificações', type: 'text', placeholder: 'Quente, Dúvida, Objeção, Sair' }, F.active('Rotear por intenção')] },
  ai_dynamic_copy: { kind: 'ai_flow_node', badgeTag: 'COPY IA', accentTone: 'indigo', width: 266, height: 192, fields: [{ key: 'tone', label: 'Tom de voz', type: 'select', options: ['Consultivo', 'Direto / Urgente', 'Amigável', 'Executivo B2B'], defaultValue: 'Consultivo' }, F.message('Variáveis / contexto')] },
  ai_human_handoff: { kind: 'ai_flow_node', badgeTag: 'IA → HUM', accentTone: 'teal', width: 266, height: 192, fields: [F.owner('Atendente / Fila'), { key: 'trigger', label: 'Quando transferir', type: 'select', options: ['Pediu humano', 'Alta intenção compra', 'Reclamação', 'Score ≥ 70'], defaultValue: 'Pediu humano' }] },
  flow_loop_retry: { kind: 'ai_flow_node', badgeTag: 'LOOP', accentTone: 'sky', width: 260, height: 188, fields: [{ key: 'maxRetries', label: 'Máx. repetições', type: 'number', defaultValue: 3 }, { key: 'intervalHours', label: 'Intervalo', type: 'number', suffix: 'h', defaultValue: 24 }] },
  business_hours_gate: { kind: 'ai_flow_node', badgeTag: 'HORÁRIO', accentTone: 'amber', width: 260, height: 214, fields: [{ key: 'startHour', label: 'Abre às', type: 'text', placeholder: '09:00' }, { key: 'endHour', label: 'Fecha às', type: 'text', placeholder: '18:00' }, { key: 'timezone', label: 'Fuso horário', type: 'select', options: ['America/Sao_Paulo', 'America/Fortaleza', 'America/Manaus', 'America/Cuiaba', 'Europe/Lisbon', 'America/New_York', 'UTC'], defaultValue: 'America/Sao_Paulo' }, { key: 'weekdaysOnly', label: 'Apenas dias úteis', type: 'boolean', defaultValue: true }] },
  frequency_cap: { kind: 'ai_flow_node', badgeTag: 'THROTTLE', accentTone: 'amber', width: 260, height: 188, fields: [{ key: 'maxPerDay', label: 'Máx. msgs / dia', type: 'number', defaultValue: 2 }, { key: 'maxPerWeek', label: 'Máx. msgs / semana', type: 'number', defaultValue: 5 }] },
  update_lead_field: { kind: 'ai_flow_node', badgeTag: 'SET FIELD', accentTone: 'sky', width: 260, height: 188, fields: [{ key: 'fieldName', label: 'Campo do lead', type: 'text', placeholder: 'Ex.: plano_interesse' }, { key: 'fieldValue', label: 'Novo valor', type: 'text', placeholder: 'Ex.: Anual VIP' }] },
  create_team_task: { kind: 'ai_flow_node', badgeTag: 'TAREFA', accentTone: 'emerald', width: 260, height: 188, fields: [F.owner('Responsável'), { key: 'channel', label: 'Onde alertar', type: 'select', options: ['Backlog Cérebro', 'WhatsApp interno', 'Slack', 'Todos'], defaultValue: 'Backlog Cérebro' }] },
  subfunnel_call: { kind: 'ai_flow_node', badgeTag: 'SUBFUNIL', accentTone: 'indigo', width: 260, height: 188, fields: [{ key: 'targetFunnel', label: 'Subfunil destino', type: 'text', placeholder: 'Nome ou ID do subfunil' }, F.active('Retornar resultado ao pai')] },
  human_approval_gate: { kind: 'ai_flow_node', badgeTag: 'APROVAÇÃO', accentTone: 'amber', width: 260, height: 192, fields: [F.owner('Aprovador'), F.sla(60), F.active('Pausar execução até aprovar')] },

  // 12. Lançamento & Eventos Ao Vivo (6)
  launch_cpl: { kind: 'launch_phase', badgeTag: 'CPL', accentTone: 'violet', width: 260, height: 196, fields: [{ key: 'episode', label: 'Episódio / Aula', type: 'select', options: ['CPL 1', 'CPL 2', 'CPL 3', 'CPL 4'], defaultValue: 'CPL 1' }, { key: 'releaseDate', label: 'Data liberação', type: 'text', placeholder: 'Seg · 08h' }, F.destUrl()] },
  launch_warmup_live: { kind: 'launch_phase', badgeTag: 'AQUECIM.', accentTone: 'rose', width: 260, height: 196, fields: [{ key: 'day', label: 'Dia / Sequência', type: 'text', placeholder: 'Dia 1 de 5' }, { key: 'schedule', label: 'Horário', type: 'text', placeholder: '20h' }] },
  launch_cart_open: { kind: 'launch_phase', badgeTag: 'ABRIU!', accentTone: 'emerald', width: 260, height: 196, fields: [{ key: 'openAt', label: 'Abertura', type: 'text', placeholder: 'Qui · 08h' }, { key: 'bonus', label: 'Bônus 1º dia', type: 'text', placeholder: 'Mentoria ao vivo' }] },
  launch_cart_close: { kind: 'launch_phase', badgeTag: 'FECHA!', accentTone: 'red', width: 260, height: 196, fields: [{ key: 'closeAt', label: 'Encerramento', type: 'text', placeholder: 'Dom · 23h59' }, { key: 'touches', label: 'Avisos últimos 24h', type: 'number', defaultValue: 4 }] },
  launch_cart_reopen: { kind: 'launch_phase', badgeTag: 'REABERT.', accentTone: 'amber', width: 260, height: 196, fields: [{ key: 'reason', label: 'Motivo / Escassez', type: 'text', placeholder: 'Vagas liberadas boleto' }, { key: 'durationHours', label: 'Duração', type: 'number', suffix: 'h', defaultValue: 24 }] },
  launch_debrief: { kind: 'launch_phase', badgeTag: 'DEBRIEF', accentTone: 'slate', width: 260, height: 196, fields: [{ key: 'surveyGoal', label: 'Foco pesquisa', type: 'text', placeholder: 'Objeção de não compra' }, F.destUrl()] },

  // 13. Infraestrutura & Contingência Meta / WhatsApp API (10)
  meta_bm_vault: {
    kind: 'meta_infra', badgeTag: 'BM COFRE', accentTone: 'indigo', width: 274, height: 214,
    fields: [
      { key: 'bmId', label: 'ID / Código BM', type: 'text', placeholder: 'Ex.: BM-01 Matriz' },
      { key: 'cnpj', label: 'CNPJ / Razão', type: 'text', placeholder: '00.000.000/0001-00' },
      { key: 'adminsCount', label: 'Admins c/ 2FA', type: 'number', defaultValue: 2 },
      { key: 'verifiedStatus', label: 'Verificação', type: 'select', options: ['Verificada', 'Em análise', 'Pendente'], defaultValue: 'Verificada' },
    ],
  },
  meta_bm_operational: {
    kind: 'meta_infra', badgeTag: 'BM', accentTone: 'blue', width: 274, height: 222,
    fields: [
      { key: 'role', label: 'Papel da BM', type: 'select', options: ['Operacional Principal', 'Operacional Secundária', 'Reserva Quente', 'Reserva Fria'], defaultValue: 'Operacional Principal' },
      { key: 'cnpj', label: 'CNPJ / Domínio', type: 'text', placeholder: 'CNPJ A · dominioa.com' },
      { key: 'adminsCount', label: 'Admins c/ 2FA', type: 'number', defaultValue: 2 },
      { key: 'status', label: 'Status Meta', type: 'select', options: ['Verificada / Ativa', 'Stand-by Fria', 'Em análise', 'Restrita'], defaultValue: 'Verificada / Ativa' },
    ],
  },
  meta_waba_account: {
    kind: 'meta_infra', badgeTag: 'WABA', accentTone: 'sky', width: 274, height: 224,
    fields: [
      { key: 'parentBm', label: 'BM vinculada', type: 'text', placeholder: 'Ex.: BM 02 · Operacional A' },
      { key: 'billingCard', label: 'Cartão / Billing', type: 'text', placeholder: 'Ex.: Cartão 01 · Final 4821' },
      { key: 'dailyLimit', label: 'Limite diário', type: 'text', placeholder: 'Ex.: R$ 5.000 / 100K msgs' },
      { key: 'webhookStatus', label: 'Webhook / Status', type: 'select', options: ['Ativa', 'Stand-by Quente', 'Stand-by Fria', 'Restrita', 'Quarentena'], defaultValue: 'Ativa' },
    ],
  },
  meta_wa_chip: {
    kind: 'meta_infra', badgeTag: 'CHIP WA', accentTone: 'emerald', width: 280, height: 238,
    fields: [
      { key: 'phoneMask', label: 'Número / Linha', type: 'text', placeholder: '+55 11 9••••-0101' },
      { key: 'wabaRef', label: 'WABA vinculada', type: 'text', placeholder: 'Ex.: WABA 01' },
      { key: 'qualityRating', label: 'Quality Rating', type: 'select', options: ['Verde', 'Amarelo', 'Vermelho'], defaultValue: 'Verde' },
      { key: 'tierLimit', label: 'Tier / Limite 24h', type: 'select', options: ['250', '1K', '10K', '100K', 'Ilimitado'], defaultValue: '10K' },
      { key: 'chipRole', label: 'Função', type: 'select', options: ['Principal', 'Escala', 'Utility / Resgate', 'Aquecimento', 'Stand-by Quente', 'Stand-by Frio', 'Quarentena'], defaultValue: 'Principal' },
      { key: 'throttlePct', label: 'Uso / Throttle %', type: 'number', suffix: '%', defaultValue: 70 },
    ],
  },
  meta_hsm_template: {
    kind: 'meta_infra', badgeTag: 'TEMPLATE', accentTone: 'violet', width: 270, height: 214,
    fields: [
      { key: 'templateName', label: 'Nome do template', type: 'text', placeholder: 'Ex.: oferta_relampago_v1' },
      { key: 'templateCategory', label: 'Categoria Meta', type: 'select', options: ['Utility', 'Marketing', 'Authentication'], defaultValue: 'Marketing' },
      { key: 'version', label: 'Versão redundância', type: 'select', options: ['A (Principal)', 'B (Backup)', 'C (Leve)'], defaultValue: 'A (Principal)' },
      { key: 'approvalStatus', label: 'Status Meta', type: 'select', options: ['Aprovado', 'Em revisão', 'Pausado', 'Rejeitado'], defaultValue: 'Aprovado' },
    ],
  },
  meta_health_monitor: {
    kind: 'meta_infra', badgeTag: 'SEMÁFORO', accentTone: 'amber', width: 274, height: 222,
    fields: [
      { key: 'greenRule', label: 'Regra Verde', type: 'text', placeholder: 'Fluxo normal até 70% Tier' },
      { key: 'yellowRule', label: 'Regra Amarelo', type: 'text', placeholder: 'Throttle 50% + Template B' },
      { key: 'redRule', label: 'Regra Vermelho', type: 'text', placeholder: 'Pausa + Failover p/ reserva' },
      { key: 'maxSpamPct', label: 'Alerta denúncia', type: 'number', suffix: '%', defaultValue: 0.5 },
    ],
  },
  meta_failover_router: {
    kind: 'meta_infra', badgeTag: 'FAILOVER', accentTone: 'amber', width: 274, height: 220,
    fields: [
      { key: 'triggerEvent', label: 'Gatilho', type: 'select', options: ['Quality < Verde', 'Erro 131048 / 131056', 'Throttle 130429', 'Falha Billing', 'BM / WABA Restrita'], defaultValue: 'Quality < Verde' },
      { key: 'sourcePool', label: 'Origem', type: 'text', placeholder: 'Ex.: Chip 01 / 02 / 04' },
      { key: 'targetBackup', label: 'Alvo reserva', type: 'text', placeholder: 'Ex.: Chip 06 (Stand-by)' },
      { key: 'idempotency', label: 'Trava anti-duplicidade', type: 'boolean', defaultValue: true },
    ],
  },
  meta_error_triage: {
    kind: 'meta_infra', badgeTag: 'ERROS API', accentTone: 'rose', width: 274, height: 218,
    fields: [
      { key: 'errorCodes', label: 'Códigos monitorados', type: 'text', placeholder: '131026 · 131048 · 131056 · 130429' },
      { key: 'autoAction', label: 'Ação automática', type: 'select', options: ['Classificar e rerotear', 'Descartar inválidos', 'Pausar lote e alertar'], defaultValue: 'Classificar e rerotear' },
      { key: 'alertThreshold', label: 'Gatilho alerta (5m)', type: 'number', suffix: 'erros', defaultValue: 15 },
    ],
  },
  meta_warmup_ramp: {
    kind: 'meta_infra', badgeTag: 'AQUECIM.', accentTone: 'teal', width: 270, height: 214,
    fields: [
      { key: 'rampStage', label: 'Fase da rampa', type: 'select', options: ['250 / dia', '1K / dia', '10K / dia', '100K / dia'], defaultValue: '1K / dia' },
      { key: 'allowedAudience', label: 'Público permitido', type: 'text', placeholder: 'Ex.: Base quente / opt-in' },
      { key: 'stableDays', label: 'Dias estáveis', type: 'number', suffix: 'd', defaultValue: 7 },
    ],
  },
  meta_quarantine_appeal: {
    kind: 'meta_infra', badgeTag: 'QUARENT.', accentTone: 'red', width: 274, height: 222,
    fields: [
      { key: 'assetRef', label: 'Ativo afetado', type: 'text', placeholder: 'Ex.: Chip 08 / WABA 08' },
      { key: 'rootCause', label: 'Causa raiz', type: 'text', placeholder: 'Ex.: Denúncia / política' },
      { key: 'ticketCode', label: 'Protocolo Meta', type: 'text', placeholder: 'Ex.: CASE-0000' },
      { key: 'appealStatus', label: 'Status', type: 'select', options: ['Em quarentena', 'Contestado', 'Reaquecendo', 'Liberado'], defaultValue: 'Em quarentena' },
    ],
  },
};

export function getExtendedNodeSpec(type: NodeTypeId): ExtendedNodeSpecDefinition | null {
  return (EXTENDED_NODE_SPECS as Record<string, ExtendedNodeSpecDefinition>)[type] ?? null;
}

export function getExtendedNodeDefaultSpec(type: NodeTypeId): NodeSpecValues | undefined {
  const def = getExtendedNodeSpec(type);
  if (!def) return undefined;
  const out: NodeSpecValues = {};
  for (const field of def.fields) {
    if (field.defaultValue !== undefined) out[field.key] = field.defaultValue;
  }
  return out;
}

export function sanitizeNodeSpec(raw: unknown): NodeSpecValues | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: NodeSpecValues = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 24) break;
    const key = k.trim().slice(0, 64);
    if (!key) continue;
    if (typeof v === 'string') {
      out[key] = v.slice(0, 500);
      count += 1;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[key] = v;
      count += 1;
    } else if (typeof v === 'boolean') {
      out[key] = v;
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}
