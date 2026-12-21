import { EXTENDED_NODE_FLOW_RECOMMENDATIONS } from './extendedNodeCatalog.ts';
import { getNodeDefaultDimensions, inferEdgeKind } from './funnelMath.ts';
import {
  NODE_CATALOG,
  type FunnelEdge,
  type FunnelNode,
  type NodeSlaConfig,
  type NodeTypeId,
  type OfferStateConfig,
} from './types.ts';

export interface FunnelBlockTemplateNode {
  key: string;
  type: NodeTypeId;
  label: string;
  subtitle?: string;
  dx: number;
  dy: number;
  defaultConversionRate?: number;
  slaConfig?: NodeSlaConfig;
  offerState?: OfferStateConfig;
}

export interface FunnelBlockTemplateEdge {
  from: string;
  to: string;
  label?: string;
  conversionRate: number;
}

export interface FunnelBlockTemplate {
  id: string;
  title: string;
  subtitle: string;
  badgeType: NodeTypeId;
  tag: string;
  isCustom?: boolean;
  createdAt?: string;
  nodes: FunnelBlockTemplateNode[];
  edges: FunnelBlockTemplateEdge[];
}

export const FUNNEL_BLOCKS: FunnelBlockTemplate[] = [
  // =========================================================================
  // 5 BLOCOS ORIGINAIS (preservados intactos)
  // =========================================================================
  {
    id: 'pix_recovery_3',
    title: 'Recuperação de Pix (3 toques)',
    subtitle: 'Pix pendente → WhatsApp 15m, 2h, 24h → Pago ou Expirado',
    badgeType: 'pix_generated',
    tag: 'Financeiro',
    nodes: [
      {
        key: 'pix',
        type: 'pix_generated',
        label: 'Pix Gerado (Pendente)',
        subtitle: 'Aguardando compensação',
        dx: 0,
        dy: 80,
        slaConfig: {
          maxMinutes: 15,
          alertEnabled: true,
          owner: 'Automação / Comercial',
          advanceCriteria: 'Confirmar compensação ou disparar toque 1 em 15m',
          playbookScript: 'Oi {{nome}}, seu código Pix ficou salvo aqui! Quer que eu reenvie o copia e cola?',
        },
      },
      { key: 'wait1', type: 'wait_delay', label: 'Aguardar 15m', subtitle: 'Tempo antes do toque 1', dx: 320, dy: 0 },
      {
        key: 'wa1',
        type: 'whatsapp_flow',
        label: 'Toque 1: Lembrete Gentil',
        subtitle: 'WhatsApp 1:1 com copia e cola',
        dx: 540,
        dy: 0,
        slaConfig: {
          maxMinutes: 120,
          alertEnabled: true,
          owner: 'SDR / Recuperação',
          playbookScript: 'Oi {{nome}}! Vi que o Pix ainda está em aberto. Precisou de ajuda com o aplicativo do banco?',
        },
      },
      { key: 'cond', type: 'condition_if', label: 'Pagou o Pix?', subtitle: 'Verifica status gateway', dx: 930, dy: 40 },
      { key: 'paid', type: 'purchase', label: 'Pix Aprovado (Recuperado)', subtitle: 'Acesso liberado na hora', dx: 1240, dy: -40 },
      { key: 'exp', type: 'pix_expired', label: 'Pix Expirado → Downsell', subtitle: 'Enviar oferta alternativa ou cartão', dx: 1240, dy: 170 },
    ],
    edges: [
      { from: 'pix', to: 'wait1', label: 'Não pagou', conversionRate: 38 },
      { from: 'wait1', to: 'wa1', label: '15m depois', conversionRate: 100 },
      { from: 'wa1', to: 'cond', label: 'Checar', conversionRate: 92 },
      { from: 'cond', to: 'paid', label: 'Sim', conversionRate: 42 },
      { from: 'cond', to: 'exp', label: 'Não', conversionRate: 58 },
    ],
  },
  {
    id: 'followup_cadence_137',
    title: 'Cadência Follow-up (D+1 / D+3 / D+7)',
    subtitle: 'Vácuo → Retomada estruturada até resposta ou inativo',
    badgeType: 'followup_active',
    tag: 'Cadência',
    nodes: [
      { key: 'vac', type: 'wa_no_reply', label: 'Sem Resposta (Vácuo)', subtitle: 'Não respondeu em 24h', dx: 0, dy: 80 },
      {
        key: 'd1',
        type: 'followup_active',
        label: 'Follow-up D+1 (Valor)',
        subtitle: 'Prova social rápida',
        dx: 310,
        dy: 80,
        slaConfig: {
          maxMinutes: 1440,
          alertEnabled: true,
          owner: 'SDR',
          playbookScript: 'Oi {{nome}}, lembrei de você hoje vendo um caso parecido com o seu. Ainda faz sentido conversarmos?',
        },
      },
      { key: 'd3', type: 'msg_ask_later', label: 'Follow-up D+3 (Pergunta)', subtitle: 'Quebra de objeção curta', dx: 620, dy: 80 },
      {
        key: 'd7',
        type: 'whatsapp_flow',
        label: 'Follow-up D+7 (Encerramento)',
        subtitle: 'Última chamada respeitosa',
        dx: 930,
        dy: 0,
        slaConfig: {
          maxMinutes: 2880,
          alertEnabled: true,
          owner: 'SDR',
          playbookScript: 'Oi {{nome}}, como não tive retorno vou pausar por aqui para não incomodar. Me chama quando quiser retomar!',
        },
      },
      { key: 'dorm', type: 'lead_dormant', label: 'Lead Inativo (Dormant)', subtitle: 'Mover para nutrição mensal', dx: 1320, dy: 170 },
      { key: 'reply', type: 'wa_reply', label: 'Respondeu no Chat', subtitle: 'Reabre janela 24h', dx: 1320, dy: -20 },
    ],
    edges: [
      { from: 'vac', to: 'd1', label: 'D+1', conversionRate: 100 },
      { from: 'd1', to: 'd3', label: 'Sem resp.', conversionRate: 78 },
      { from: 'd3', to: 'd7', label: 'Sem resp.', conversionRate: 74 },
      { from: 'd7', to: 'reply', label: 'Retomou', conversionRate: 28 },
      { from: 'd7', to: 'dorm', label: 'Encerrou', conversionRate: 72 },
    ],
  },
  {
    id: 'noshow_rescue',
    title: 'Resgate de No-Show',
    subtitle: 'Faltou à call → Fila SLA → Reagendamento → Show-up',
    badgeType: 'no_show',
    tag: 'Comercial',
    nodes: [
      { key: 'ns', type: 'no_show', label: 'No-Show (Faltou Call)', subtitle: 'Não entrou em 10 min', dx: 0, dy: 80 },
      {
        key: 'queue',
        type: 'support_queue',
        label: 'Fila Urgente SDR',
        subtitle: 'Retorno em até 15m',
        dx: 310,
        dy: 80,
        slaConfig: {
          maxMinutes: 15,
          alertEnabled: true,
          owner: 'SDR / Closer',
          playbookScript: 'Oi {{nome}}, te aguardei na nossa conversa agora há pouco. Aconteceu algum imprevisto? Consigo encaixar hoje às 16h ou amanhã às 10h.',
        },
      },
      { key: 'book', type: 'calendar_booking', label: 'Reagendamento', subtitle: 'Novo horário confirmado', dx: 620, dy: 80 },
      { key: 'show', type: 'meeting_showup', label: 'Compareceu (Show-up)', subtitle: 'Call realizada com closer', dx: 920, dy: 20 },
      { key: 'lost', type: 'lead_lost', label: 'Perdido / Reengajar depois', subtitle: '2 faltas consecutivas', dx: 920, dy: 210 },
    ],
    edges: [
      { from: 'ns', to: 'queue', label: 'Resgatar', conversionRate: 100 },
      { from: 'queue', to: 'book', label: 'Reagendou', conversionRate: 46 },
      { from: 'book', to: 'show', label: 'Entrou', conversionRate: 78 },
      { from: 'queue', to: 'lost', label: 'Sem retorno', conversionRate: 54 },
    ],
  },
  {
    id: 'sdr_qualification_call',
    title: 'Qualificação SDR + Call',
    subtitle: 'MQL → Triagem SDR → SQL → Reunião → Proposta',
    badgeType: 'sdr_call',
    tag: 'High-Ticket',
    nodes: [
      { key: 'mql', type: 'lead_mql', label: 'MQL (Qualificado Mkt)', subtitle: 'Atingiu score mínimo', dx: 0, dy: 40 },
      {
        key: 'sdr',
        type: 'sdr_call',
        label: 'Triagem SDR',
        subtitle: 'Confirma dor, prazo e verba',
        dx: 310,
        dy: 40,
        slaConfig: {
          maxMinutes: 60,
          alertEnabled: true,
          owner: 'SDR',
          advanceCriteria: 'Confirmar orçamento compatível e decisor na call',
        },
      },
      { key: 'sql', type: 'lead_sql', label: 'SQL (Qualificado Vendas)', subtitle: 'Passou na triagem', dx: 640, dy: 40 },
      { key: 'closer', type: 'closer_meeting', label: 'Reunião Closer', subtitle: 'Diagnóstico e fechamento', dx: 950, dy: 40 },
      { key: 'won', type: 'contract_won', label: 'Contrato Fechado', subtitle: 'Ganho (Closed-Won)', dx: 1280, dy: 40 },
    ],
    edges: [
      { from: 'mql', to: 'sdr', label: 'Distribuir', conversionRate: 100 },
      { from: 'sdr', to: 'sql', label: 'Qualificado', conversionRate: 52 },
      { from: 'sql', to: 'closer', label: 'Call marcada', conversionRate: 78 },
      { from: 'closer', to: 'won', label: 'Fechou', conversionRate: 34 },
    ],
  },
  {
    id: 'post_purchase_vip',
    title: 'Boas-vindas Pós-compra & VIP',
    subtitle: 'Cliente Ativo → Onboarding → Oferta Upsell → VIP',
    badgeType: 'customer_vip',
    tag: 'Retenção',
    nodes: [
      { key: 'active', type: 'customer_active', label: 'Cliente Ativo', subtitle: 'Pagamento confirmado', dx: 0, dy: 50 },
      { key: 'members', type: 'members_area', label: 'Onboarding / Membros', subtitle: 'Primeira vitória rápida', dx: 310, dy: 0 },
      {
        key: 'upsell',
        type: 'upsell',
        label: 'Oferta Upsell / Renovação',
        subtitle: 'Próximo degrau da escada',
        dx: 600,
        dy: 30,
        offerState: { status: 'upsell_active', priceLabel: 'R$ 997', fallbackAction: 'downsell' },
      },
      { key: 'vip', type: 'customer_vip', label: 'Cliente Recorrente / VIP', subtitle: 'Alto LTV & indicação', dx: 910, dy: 50 },
    ],
    edges: [
      { from: 'active', to: 'members', label: 'Liberar acesso', conversionRate: 100 },
      { from: 'members', to: 'upsell', label: 'Ativado', conversionRate: 64 },
      { from: 'upsell', to: 'vip', label: 'Aceitou', conversionRate: 24 },
    ],
  },

  // =========================================================================
  // 33 NOVOS BLOCOS CANÔNICOS (Total: 38 modelos cobrindo 100% dos 94 nós)
  // =========================================================================
  {
    id: 'wa_blast_full_cycle',
    title: 'Disparo WhatsApp Ciclo Completo',
    subtitle: 'Base → Disparo → Leu / Clicou / Respondeu / Vácuo / Falha',
    badgeType: 'whatsapp_blast',
    tag: 'WhatsApp',
    nodes: [
      { key: 'seg', type: 'audience_segment', label: 'Base Segmentada', subtitle: 'Opt-in validado', dx: 0, dy: 120 },
      { key: 'blast', type: 'whatsapp_blast', label: 'Disparo HSM Oficial', subtitle: 'Broadcast em lotes', dx: 310, dy: 120 },
      { key: 'read', type: 'wa_read', label: 'Leu (Tick Azul)', subtitle: 'Confirmação de leitura', dx: 640, dy: 20 },
      { key: 'fail', type: 'delivery_failed', label: 'Falha Entrega', subtitle: 'Fallback SMS / E-mail', dx: 640, dy: 250 },
      { key: 'reply', type: 'wa_reply', label: 'Respondeu', subtitle: 'Abriu janela 24h', dx: 970, dy: -40 },
      { key: 'norep', type: 'wa_no_reply', label: 'Vácuo 24h', subtitle: 'Aciona follow-up', dx: 970, dy: 120 },
      { key: 'sms', type: 'sms_push', label: 'Fallback SMS', subtitle: 'Canal reserva', dx: 970, dy: 270 },
    ],
    edges: [
      { from: 'seg', to: 'blast', label: 'Enviar', conversionRate: 100 },
      { from: 'blast', to: 'read', label: 'Entregue', conversionRate: 84 },
      { from: 'blast', to: 'fail', label: 'Inválido', conversionRate: 8 },
      { from: 'read', to: 'reply', label: 'Respondeu', conversionRate: 32 },
      { from: 'read', to: 'norep', label: 'Sem resp.', conversionRate: 68 },
      { from: 'fail', to: 'sms', label: 'Plano B', conversionRate: 100 },
    ],
  },
  {
    id: 'wa_group_launch_warmup',
    title: 'Aquecimento Grupo VIP (3 dias)',
    subtitle: 'Página VIP → Grupo → D-2 Conteúdo → Abertura → Checkout',
    badgeType: 'whatsapp_group',
    tag: 'Lançamento',
    nodes: [
      { key: 'page', type: 'vip_group_page', label: 'Página Grupo VIP', subtitle: 'Entrada na comunidade', dx: 0, dy: 60 },
      { key: 'grp', type: 'whatsapp_group', label: 'Aquecimento D-2 / D-1', subtitle: 'Provas sociais e enquete', dx: 320, dy: 60 },
      { key: 'lot', type: 'offer_lot_change', label: 'Abertura de Lote 1', subtitle: 'Link liberado no grupo', dx: 640, dy: 60, offerState: { status: 'lot_1', fallbackAction: 'waitlist' } },
      { key: 'chk', type: 'checkout', label: 'Checkout Lote 1', subtitle: 'Urgência de vagas', dx: 960, dy: 60 },
    ],
    edges: [
      { from: 'page', to: 'grp', label: 'Entrou', conversionRate: 68 },
      { from: 'grp', to: 'lot', label: 'Abriu', conversionRate: 54 },
      { from: 'lot', to: 'chk', label: 'Clicou', conversionRate: 36 },
    ],
  },
  {
    id: 'wa_1to1_assisted_close',
    title: 'Fechamento Assistido 1:1',
    subtitle: 'Conversa 1:1 → Diagnóstico → Link Pix → Venda Assistida',
    badgeType: 'assisted_sale',
    tag: 'WhatsApp',
    nodes: [
      {
        key: 'wa',
        type: 'whatsapp_flow',
        label: 'Conversa 1:1',
        subtitle: 'Atendimento consultivo',
        dx: 0,
        dy: 60,
        slaConfig: { maxMinutes: 15, alertEnabled: true, owner: 'Closer / SDR', playbookScript: 'Oi {{nome}}! Entendi seu cenário. Posso te mandar a condição especial com link Pix agora?' },
      },
      { key: 'pix', type: 'pix_generated', label: 'Link Pix Enviado', subtitle: 'Condição à vista', dx: 350, dy: 60 },
      { key: 'sale', type: 'assisted_sale', label: 'Venda Assistida 1:1', subtitle: 'Fechou no chat', dx: 690, dy: 0 },
      { key: 'obj', type: 'msg_objection', label: 'Dúvida / Objeção', subtitle: 'Quebrar e retornar', dx: 690, dy: 160 },
    ],
    edges: [
      { from: 'wa', to: 'pix', label: 'Mandou link', conversionRate: 52 },
      { from: 'pix', to: 'sale', label: 'Pagou', conversionRate: 64 },
      { from: 'pix', to: 'obj', label: 'Travou', conversionRate: 36 },
    ],
  },
  {
    id: 'wa_link_to_checkout',
    title: 'Clique no Link → Checkout',
    subtitle: 'Link/Botão → Oferta / Checkout → Compra ou Abandono',
    badgeType: 'wa_link_click',
    tag: 'Conversão',
    nodes: [
      { key: 'clk', type: 'wa_link_click', label: 'Clicou no Link / Botão', subtitle: 'Alta intenção', dx: 0, dy: 60 },
      { key: 'chk', type: 'checkout', label: 'Checkout Direto', subtitle: 'Pix e Cartão', dx: 310, dy: 60 },
      { key: 'buy', type: 'purchase', label: 'Compra Aprovada', subtitle: 'Acesso imediato', dx: 640, dy: -20 },
      { key: 'abd', type: 'checkout_abandon', label: 'Abandonou Checkout', subtitle: 'Dispara resgate', dx: 640, dy: 160 },
    ],
    edges: [
      { from: 'clk', to: 'chk', label: 'Abriu checkout', conversionRate: 62 },
      { from: 'chk', to: 'buy', label: 'Pagou', conversionRate: 44 },
      { from: 'chk', to: 'abd', label: 'Saiu', conversionRate: 56 },
    ],
  },
  {
    id: 'delivery_fallback_omnichannel',
    title: 'Fallback Omnichannel (SMS + E-mail)',
    subtitle: 'Não entregue → SMS reserva → E-mail → Higienização',
    badgeType: 'delivery_failed',
    tag: 'Entregabilidade',
    nodes: [
      { key: 'fail', type: 'delivery_failed', label: 'Falha / Inválido', subtitle: 'Sem WhatsApp ou bloqueado', dx: 0, dy: 80 },
      { key: 'sms', type: 'sms_push', label: 'Fallback SMS', subtitle: 'Mensagem curta com link', dx: 320, dy: 0 },
      { key: 'mail', type: 'email_blast', label: 'Fallback E-mail', subtitle: 'Backup por e-mail', dx: 320, dy: 170 },
      { key: 'tag', type: 'crm_tag', label: 'Tag Número Inválido', subtitle: 'Limpeza de base', dx: 650, dy: 80 },
    ],
    edges: [
      { from: 'fail', to: 'sms', label: 'Tentar SMS', conversionRate: 60 },
      { from: 'fail', to: 'mail', label: 'Tentar E-mail', conversionRate: 40 },
      { from: 'sms', to: 'tag', label: 'Sem entrega', conversionRate: 25 },
      { from: 'mail', to: 'tag', label: 'Bounce', conversionRate: 20 },
    ],
  },
  {
    id: 'optout_lgpd_suppression',
    title: 'Supressão & Saída Segura (LGPD)',
    subtitle: 'Opt-out / Bloqueio / Spam → Tag LGPD → Pausa Total',
    badgeType: 'opt_out',
    tag: 'Compliance',
    nodes: [
      { key: 'out', type: 'opt_out', label: 'Pediu SAIR (Opt-out)', subtitle: 'Descadastro imediato', dx: 0, dy: 60 },
      { key: 'tag', type: 'crm_tag', label: 'Tag Supressão LGPD', subtitle: 'Remove de todas listas', dx: 310, dy: 60 },
      { key: 'wh', type: 'webhook_out', label: 'Alerta Saúde Chip / CRM', subtitle: 'Log de compliance', dx: 630, dy: 60 },
    ],
    edges: [
      { from: 'out', to: 'tag', label: 'Suprimir', conversionRate: 100 },
      { from: 'tag', to: 'wh', label: 'Sincronizar', conversionRate: 100 },
    ],
  },
  {
    id: 'meta_vsl_checkout',
    title: 'Tráfego Pago → VSL → Checkout',
    subtitle: 'Anúncio → VSL → Retenção 75% → Checkout → Compra',
    badgeType: 'vsl',
    tag: 'Perpétuo',
    nodes: [
      { key: 'ad', type: 'meta_ads', label: 'Anúncio (Tráfego)', subtitle: 'Criativo vencedor', dx: 0, dy: 60 },
      { key: 'vsl', type: 'vsl', label: 'Página VSL', subtitle: 'Pitch principal em vídeo', dx: 310, dy: 60 },
      { key: 'ret', type: 'video_retention', label: 'Retenção 75% Vídeo', subtitle: 'Lead altamente aquecido', dx: 630, dy: 60 },
      { key: 'chk', type: 'checkout', label: 'Checkout + Bump', subtitle: 'Pix / Cartão', dx: 950, dy: 0 },
      { key: 'buy', type: 'purchase', label: 'Compra Aprovada', subtitle: 'Venda confirmada', dx: 1270, dy: 0 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Dúvidas no WhatsApp', subtitle: 'Resgate de indecisos', dx: 950, dy: 190 },
    ],
    edges: [
      { from: 'ad', to: 'vsl', label: 'Clique', conversionRate: 100 },
      { from: 'vsl', to: 'ret', label: 'Assistiu 75%', conversionRate: 34 },
      { from: 'ret', to: 'chk', label: 'Botão CTA', conversionRate: 42 },
      { from: 'chk', to: 'buy', label: 'Pagou', conversionRate: 46 },
      { from: 'vsl', to: 'wa', label: 'Chamou', conversionRate: 8 },
    ],
  },
  {
    id: 'presell_quiz_whatsapp',
    title: 'Presell / Quiz → WhatsApp 1:1',
    subtitle: 'Advertorial → Quiz Diagnóstico → Score → Atendimento',
    badgeType: 'quiz_interactive',
    tag: 'Aquisição',
    nodes: [
      { key: 'pre', type: 'presell', label: 'Advertorial / Presell', subtitle: 'Quebra padrão inicial', dx: 0, dy: 60 },
      { key: 'quiz', type: 'quiz_interactive', label: 'Quiz Interativo', subtitle: 'Segmenta perfil do lead', dx: 310, dy: 60 },
      { key: 'score', type: 'score_trigger', label: 'Score do Perfil', subtitle: 'Classifica Frio/MQL/SQL', dx: 620, dy: 60 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Resultado no WhatsApp', subtitle: 'Oferta personalizada', dx: 940, dy: 60 },
    ],
    edges: [
      { from: 'pre', to: 'quiz', label: 'Avançou', conversionRate: 52 },
      { from: 'quiz', to: 'score', label: 'Finalizou', conversionRate: 64 },
      { from: 'score', to: 'wa', label: 'Enviou resultado', conversionRate: 78 },
    ],
  },
  {
    id: 'manychat_dm_to_offer',
    title: 'ManyChat DM → Oferta / SDR',
    subtitle: 'Comentário IG → Direct → Captura WA → Oferta',
    badgeType: 'manychat_dm',
    tag: 'Social',
    nodes: [
      { key: 'dm', type: 'manychat_dm', label: 'Automação DM / Comentário', subtitle: 'Palavra-chave no post', dx: 0, dy: 60 },
      { key: 'form', type: 'form_submit', label: 'Deixou WhatsApp', subtitle: 'Opt-in no Direct', dx: 310, dy: 60 },
      { key: 'cond', type: 'condition_if', label: 'Qualificado?', subtitle: 'Pergunta filtro', dx: 620, dy: 60 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Atendimento SDR', subtitle: 'Abordagem imediata', dx: 940, dy: -20 },
      { key: 'lp', type: 'landing', label: 'Página de Oferta', subtitle: 'Compra self-service', dx: 940, dy: 160 },
    ],
    edges: [
      { from: 'dm', to: 'form', label: 'Respondeu', conversionRate: 48 },
      { from: 'form', to: 'cond', label: 'Filtrar', conversionRate: 100 },
      { from: 'cond', to: 'wa', label: 'Sim', conversionRate: 42 },
      { from: 'cond', to: 'lp', label: 'Não', conversionRate: 58 },
    ],
  },
  {
    id: 'optin_magnet_nurture',
    title: 'Captura Isca → Nutrição → Oferta',
    subtitle: 'Opt-in → Obrigado + VIP → Sequência E-mail → Tripwire',
    badgeType: 'optin',
    tag: 'Captura',
    nodes: [
      { key: 'opt', type: 'optin', label: 'Página de Captura', subtitle: 'Isca digital forte', dx: 0, dy: 60 },
      { key: 'ty', type: 'thank_you', label: 'Obrigado + Grupo VIP', subtitle: 'Entrega imediata', dx: 310, dy: 60 },
      { key: 'seq', type: 'email_sequence', label: 'Sequência 5 E-mails', subtitle: 'Dor → Método → Oferta', dx: 630, dy: -10 },
      { key: 'lp', type: 'landing', label: 'Oferta de Entrada', subtitle: 'Tripwire baixa fricção', dx: 950, dy: 60 },
    ],
    edges: [
      { from: 'opt', to: 'ty', label: 'Cadastrou', conversionRate: 36 },
      { from: 'ty', to: 'seq', label: 'Iniciou', conversionRate: 100 },
      { from: 'seq', to: 'lp', label: 'Clicou oferta', conversionRate: 24 },
    ],
  },
  {
    id: 'email_resend_fallback',
    title: 'E-mail + Reenvio Não-Abertos + SMS',
    subtitle: 'Broadcast → Aguarda 24h → Reenvia assunto B → SMS',
    badgeType: 'email_blast',
    tag: 'E-mail',
    nodes: [
      { key: 'em', type: 'email_blast', label: 'Disparo E-mail (Assunto A)', subtitle: 'Envio principal', dx: 0, dy: 60 },
      { key: 'wt', type: 'wait_delay', label: 'Aguardar 24h', subtitle: 'Janela de abertura', dx: 310, dy: 60 },
      { key: 're', type: 'email_resend_unopened', label: 'Reenvio Não-Abertos', subtitle: 'Novo assunto + prévia', dx: 620, dy: 60 },
      { key: 'sms', type: 'sms_push', label: 'SMS p/ Quem Ignorou', subtitle: 'Último toque direto', dx: 940, dy: 140 },
      { key: 'chk', type: 'checkout', label: 'Checkout Oferta', subtitle: 'Link rastreado UTM', dx: 940, dy: -20 },
    ],
    edges: [
      { from: 'em', to: 'wt', label: 'Enviou', conversionRate: 100 },
      { from: 'wt', to: 're', label: 'Não abriu', conversionRate: 78 },
      { from: 're', to: 'chk', label: 'Clicou', conversionRate: 14 },
      { from: 're', to: 'sms', label: 'Ignorou', conversionRate: 86 },
    ],
  },
  {
    id: 'voice_drop_reactivation',
    title: 'Torpedo de Voz → Retorno WhatsApp',
    subtitle: 'Base Fria → Áudio URA → Retorno Chat → Oferta',
    badgeType: 'voice_drop',
    tag: 'Reativação',
    nodes: [
      { key: 'vd', type: 'voice_drop', label: 'Torpedo de Voz / URA', subtitle: 'Áudio curto e pessoal', dx: 0, dy: 60 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Abertura no WhatsApp', subtitle: 'Convite para responder', dx: 320, dy: 60 },
      { key: 'rep', type: 'wa_reply', label: 'Respondeu', subtitle: 'Lead reativado', dx: 640, dy: 60 },
    ],
    edges: [
      { from: 'vd', to: 'wa', label: 'Escutou', conversionRate: 24 },
      { from: 'wa', to: 'rep', label: 'Respondeu', conversionRate: 38 },
    ],
  },
  {
    id: 'webinar_full_flow',
    title: 'Webinar Ao Vivo + Replay 48h',
    subtitle: 'Inscrição → Lembretes → Sala Ao Vivo → Checkout / Replay',
    badgeType: 'webinar_reg',
    tag: 'Lançamento',
    nodes: [
      { key: 'reg', type: 'webinar_reg', label: 'Inscrição Webinar', subtitle: 'Registro da aula', dx: 0, dy: 60 },
      { key: 'sms', type: 'sms_push', label: 'Lembrete 24h / 1h / Vivo', subtitle: 'Maximiza show-up', dx: 310, dy: 60 },
      { key: 'live', type: 'webinar_live', label: 'Sala Ao Vivo / Replay', subtitle: 'Conteúdo + pitch', dx: 630, dy: 60 },
      { key: 'chk', type: 'checkout', label: 'Checkout do Pitch', subtitle: 'Bônus de ação rápida', dx: 950, dy: 0 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Replay + Dúvidas 48h', subtitle: 'Fecha quem saiu cedo', dx: 950, dy: 180 },
    ],
    edges: [
      { from: 'reg', to: 'sms', label: 'Inscreveu', conversionRate: 100 },
      { from: 'sms', to: 'live', label: 'Entrou', conversionRate: 44 },
      { from: 'live', to: 'chk', label: 'Clicou pitch', conversionRate: 18 },
      { from: 'live', to: 'wa', label: 'Sem compra', conversionRate: 82 },
    ],
  },
  {
    id: 'booking_anti_noshow',
    title: 'Agenda + Cadência Anti No-Show',
    subtitle: 'Agenda → Confirmação WA → Lembrete 2h/15m → Show-up / No-Show',
    badgeType: 'calendar_booking',
    tag: 'Comercial',
    nodes: [
      { key: 'bk', type: 'calendar_booking', label: 'Agenda / Call Marcada', subtitle: 'Horário travado', dx: 0, dy: 60 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Confirmação 24h Antes', subtitle: 'Pedir resposta SIM', dx: 320, dy: 60, slaConfig: { maxMinutes: 120, alertEnabled: true, owner: 'SDR', playbookScript: 'Oi {{nome}}, nossa conversa está confirmada para amanhã às {{hora}}. Responde SIM para eu manter seu horário reservado!' } },
      { key: 'sms', type: 'sms_push', label: 'Lembrete 2h + 15m', subtitle: 'Link direto da sala', dx: 640, dy: 60 },
      { key: 'show', type: 'meeting_showup', label: 'Compareceu (Show-up)', subtitle: 'Avança p/ diagnóstico', dx: 960, dy: -20 },
      { key: 'ns', type: 'no_show', label: 'No-Show', subtitle: 'Aciona resgate urgente', dx: 960, dy: 170 },
    ],
    edges: [
      { from: 'bk', to: 'wa', label: 'Confirmar', conversionRate: 100 },
      { from: 'wa', to: 'sms', label: 'Lembrar', conversionRate: 88 },
      { from: 'sms', to: 'show', label: 'Entrou', conversionRate: 76 },
      { from: 'sms', to: 'ns', label: 'Faltou', conversionRate: 24 },
    ],
  },
  {
    id: 'ecommerce_cart_abandon',
    title: 'Carrinho Loja + Recuperação 3 Toques',
    subtitle: 'Carrinho → Checkout → Abandono → WA / E-mail / Cupom',
    badgeType: 'ecommerce_cart',
    tag: 'E-commerce',
    nodes: [
      { key: 'cart', type: 'ecommerce_cart', label: 'Produto / Carrinho', subtitle: 'Itens selecionados', dx: 0, dy: 60 },
      { key: 'chk', type: 'checkout', label: 'Checkout Loja', subtitle: 'Frete + pagamento', dx: 310, dy: 60 },
      { key: 'abd', type: 'checkout_abandon', label: 'Abandonou Carrinho', subtitle: 'Não concluiu', dx: 620, dy: 160 },
      { key: 'buy', type: 'purchase', label: 'Pedido Aprovado', subtitle: 'Confirmação envio', dx: 620, dy: -20 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Resgate c/ Cupom 5%', subtitle: '1h após abandono', dx: 940, dy: 160 },
    ],
    edges: [
      { from: 'cart', to: 'chk', label: 'Avançou', conversionRate: 48 },
      { from: 'chk', to: 'buy', label: 'Pagou', conversionRate: 52 },
      { from: 'chk', to: 'abd', label: 'Abandonou', conversionRate: 48 },
      { from: 'abd', to: 'wa', label: 'Recuperar', conversionRate: 100 },
    ],
  },
  {
    id: 'checkout_full_value_ladder',
    title: 'Escada de Valor Completa (Bump + OTO + Downsell)',
    subtitle: 'Checkout → Order Bump → Upsell 1-Clique → Downsell',
    badgeType: 'checkout',
    tag: 'Receita',
    nodes: [
      { key: 'chk', type: 'checkout', label: 'Checkout Principal', subtitle: 'Produto core', dx: 0, dy: 60 },
      { key: 'bmp', type: 'order_bump', label: 'Order Bump', subtitle: 'Adicional no caixa', dx: 310, dy: 60, offerState: { status: 'active', priceLabel: 'R$ 67', fallbackAction: 'none' } },
      { key: 'up', type: 'upsell', label: 'Upsell (OTO)', subtitle: 'Oferta 1-clique pós-compra', dx: 620, dy: -20, offerState: { status: 'upsell_active', priceLabel: 'R$ 497', fallbackAction: 'downsell' } },
      { key: 'dn', type: 'downsell', label: 'Downsell', subtitle: 'Alternativa menor ticket', dx: 940, dy: 140, offerState: { status: 'active', priceLabel: 'R$ 197', fallbackAction: 'none' } },
      { key: 'vip', type: 'customer_vip', label: 'Cliente VIP', subtitle: 'Alto LTV', dx: 940, dy: -40 },
    ],
    edges: [
      { from: 'chk', to: 'bmp', label: 'Iniciou', conversionRate: 100 },
      { from: 'bmp', to: 'up', label: 'Comprou', conversionRate: 44 },
      { from: 'up', to: 'vip', label: 'Aceitou OTO', conversionRate: 22 },
      { from: 'up', to: 'dn', label: 'Recusou', conversionRate: 78 },
    ],
  },
  {
    id: 'card_declined_rescue',
    title: 'Resgate de Cartão Recusado',
    subtitle: 'Falha cartão → Link Pix imediato + Contato humano',
    badgeType: 'card_declined',
    tag: 'Financeiro',
    nodes: [
      { key: 'dec', type: 'card_declined', label: 'Cartão Recusado', subtitle: 'Limite ou antifraude', dx: 0, dy: 60 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Resgate 10 min (Pix)', subtitle: 'Oferece Pix ou outro cartão', dx: 320, dy: 60, slaConfig: { maxMinutes: 15, alertEnabled: true, owner: 'Recuperação', playbookScript: 'Oi {{nome}}, o banco recusou a tentativa no cartão (acontece direto!). Separei seu link Pix ou outro cartão aqui pra não perder sua vaga.' } },
      { key: 'pix', type: 'pix_generated', label: 'Pix Alternativo Gerado', subtitle: 'Aguardando pagamento', dx: 640, dy: 0 },
      { key: 'paid', type: 'purchase', label: 'Pagamento Recuperado', subtitle: 'Venda salva', dx: 960, dy: 0 },
      { key: 'lost', type: 'lead_lost', label: 'Não Converteu', subtitle: 'Reengajar em 30d', dx: 640, dy: 180 },
    ],
    edges: [
      { from: 'dec', to: 'wa', label: 'Imediato', conversionRate: 100 },
      { from: 'wa', to: 'pix', label: 'Trocou p/ Pix', conversionRate: 38 },
      { from: 'pix', to: 'paid', label: 'Pagou', conversionRate: 62 },
      { from: 'wa', to: 'lost', label: 'Sem retorno', conversionRate: 62 },
    ],
  },
  {
    id: 'checkout_abandon_3touch',
    title: 'Resgate Abandono Checkout (3 canais)',
    subtitle: 'Abandono → WhatsApp 15m → E-mail 4h → SMS/Cupom 24h',
    badgeType: 'checkout_abandon',
    tag: 'Recuperação',
    nodes: [
      { key: 'abd', type: 'checkout_abandon', label: 'Abandonou Checkout', subtitle: 'Intenção quente', dx: 0, dy: 80 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Toque 1: WhatsApp 15m', subtitle: 'Quebra dúvida rápida', dx: 310, dy: 0, slaConfig: { maxMinutes: 15, alertEnabled: true, owner: 'Recuperação', playbookScript: 'Oi {{nome}}, vi que você chegou até o pagamento mas não finalizou. Ficou alguma dúvida sobre garantia ou parcelamento?' } },
      { key: 'em', type: 'email_blast', label: 'Toque 2: E-mail 4h', subtitle: 'Prova social + objeções', dx: 630, dy: 80 },
      { key: 'sms', type: 'sms_push', label: 'Toque 3: SMS Cupom 24h', subtitle: 'Última chamada', dx: 950, dy: 80 },
      { key: 'buy', type: 'purchase', label: 'Venda Recuperada', subtitle: 'Resgate concluído', dx: 950, dy: -70 },
    ],
    edges: [
      { from: 'abd', to: 'wa', label: '15m', conversionRate: 100 },
      { from: 'wa', to: 'buy', label: 'Comprou', conversionRate: 18 },
      { from: 'wa', to: 'em', label: 'Não comprou', conversionRate: 82 },
      { from: 'em', to: 'sms', label: 'Sem clique', conversionRate: 74 },
    ],
  },
  {
    id: 'application_routing_ht',
    title: 'Roteamento Aplicação High-Ticket',
    subtitle: 'Aplicação → Score → Closer (alto) / SDR (médio) / Downsell (baixo)',
    badgeType: 'application',
    tag: 'High-Ticket',
    nodes: [
      { key: 'app', type: 'application', label: 'Aplicação High-Ticket', subtitle: 'Formulário faturamento', dx: 0, dy: 100 },
      { key: 'sc', type: 'score_trigger', label: 'Avaliação de Score', subtitle: 'Verba + urgência', dx: 310, dy: 100 },
      { key: 'cl', type: 'calendar_booking', label: 'Agenda Direta Closer', subtitle: 'Score alto (SQL)', dx: 640, dy: -40 },
      { key: 'sdr', type: 'sdr_call', label: 'Triagem SDR', subtitle: 'Score médio (MQL)', dx: 640, dy: 100 },
      { key: 'dn', type: 'downsell', label: 'Oferta Curso / Low-Ticket', subtitle: 'Score baixo', dx: 640, dy: 240 },
    ],
    edges: [
      { from: 'app', to: 'sc', label: 'Enviou', conversionRate: 100 },
      { from: 'sc', to: 'cl', label: 'Score ≥ 80', conversionRate: 28 },
      { from: 'sc', to: 'sdr', label: 'Score 50-79', conversionRate: 44 },
      { from: 'sc', to: 'dn', label: 'Score < 50', conversionRate: 28 },
    ],
  },
  {
    id: 'closer_proposal_followup',
    title: 'Call Closer → Proposta → Fechamento',
    subtitle: 'Show-up → Closer → Proposta → Follow-up → Contrato Fechado',
    badgeType: 'proposal',
    tag: 'High-Ticket',
    nodes: [
      { key: 'show', type: 'meeting_showup', label: 'Compareceu (Show-up)', subtitle: 'Entrou na reunião', dx: 0, dy: 60 },
      { key: 'cl', type: 'closer_meeting', label: 'Diagnóstico Closer', subtitle: 'Apresentação da oferta', dx: 310, dy: 60 },
      { key: 'prop', type: 'proposal', label: 'Proposta Enviada', subtitle: 'Condição formalizada', dx: 620, dy: 60 },
      { key: 'fu', type: 'followup_active', label: 'Follow-up D+1 / D+3 / D+5', subtitle: 'Acompanhamento ativo', dx: 930, dy: 160, slaConfig: { maxMinutes: 1440, alertEnabled: true, owner: 'Closer' } },
      { key: 'won', type: 'contract_won', label: 'Contrato Fechado', subtitle: 'Ganho (Closed-Won)', dx: 930, dy: -20 },
    ],
    edges: [
      { from: 'show', to: 'cl', label: 'Iniciou', conversionRate: 100 },
      { from: 'cl', to: 'prop', label: 'Apresentou', conversionRate: 78 },
      { from: 'prop', to: 'won', label: 'Fechou', conversionRate: 36 },
      { from: 'prop', to: 'fu', label: 'Pensando', conversionRate: 64 },
    ],
  },
  {
    id: 'contract_onboarding_referral',
    title: 'Kickoff Cliente + Indicação',
    subtitle: 'Contrato Fechado → Onboarding → Cliente VIP → Indicação',
    badgeType: 'contract_won',
    tag: 'Pós-Venda',
    nodes: [
      { key: 'won', type: 'contract_won', label: 'Contrato Fechado', subtitle: 'Ganho comercial', dx: 0, dy: 50 },
      { key: 'mb', type: 'members_area', label: 'Kickoff & Onboarding', subtitle: 'Primeira entrega 7d', dx: 310, dy: 50 },
      { key: 'vip', type: 'customer_vip', label: 'Cliente VIP / Case', subtitle: 'Resultado validado', dx: 620, dy: 50 },
      { key: 'ref', type: 'affiliate', label: 'Programa de Indicação', subtitle: 'Traz novos leads quentes', dx: 930, dy: 50 },
    ],
    edges: [
      { from: 'won', to: 'mb', label: 'Ativar', conversionRate: 100 },
      { from: 'mb', to: 'vip', label: 'Entregou valor', conversionRate: 82 },
      { from: 'vip', to: 'ref', label: 'Indicar', conversionRate: 34 },
    ],
  },
  {
    id: 'subscription_dunning_rescue',
    title: 'Régua Dunning (Assinatura Atrasada)',
    subtitle: 'Atraso → WA + E-mail D+1/D+3/D+7 → Renova ou Downgrade',
    badgeType: 'subscription_overdue',
    tag: 'Recorrência',
    nodes: [
      { key: 'ov', type: 'subscription_overdue', label: 'Assinatura Atrasada', subtitle: 'Falha renovação mensal', dx: 0, dy: 80 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Aviso D+1 (Link Pix/Cartão)', subtitle: 'Evita corte de acesso', dx: 320, dy: 80, slaConfig: { maxMinutes: 1440, alertEnabled: true, owner: 'CS / Retenção', playbookScript: 'Oi {{nome}}, tivemos uma falha na renovação da sua assinatura. Segue o link rápido pra manter seu acesso ativo sem interrupção.' } },
      { key: 'mrr', type: 'subscription_mrr', label: 'Renovação Salva (MRR)', subtitle: 'Cliente regularizado', dx: 660, dy: -20 },
      { key: 'dg', type: 'plan_downgrade', label: 'Oferta Downgrade / Pausa', subtitle: 'Segura churn', dx: 660, dy: 180 },
    ],
    edges: [
      { from: 'ov', to: 'wa', label: 'Acionar', conversionRate: 100 },
      { from: 'wa', to: 'mrr', label: 'Pagou', conversionRate: 48 },
      { from: 'wa', to: 'dg', label: 'Não pagou', conversionRate: 52 },
    ],
  },
  {
    id: 'refund_retention_flow',
    title: 'Retenção de Reembolso / Chargeback',
    subtitle: 'Pedido estorno → Fila SLA CS → Resgate ou Perda',
    badgeType: 'refund_chargeback',
    tag: 'Retenção',
    nodes: [
      { key: 'rf', type: 'refund_chargeback', label: 'Pedido de Reembolso', subtitle: 'Alerta imediato', dx: 0, dy: 60 },
      { key: 'q', type: 'support_queue', label: 'Fila Prioritária CS', subtitle: 'Contato humano em 1h', dx: 320, dy: 60, slaConfig: { maxMinutes: 60, alertEnabled: true, owner: 'Suporte / CS', playbookScript: 'Oi {{nome}}, vi seu pedido e quero entender o que faltou pra te ajudar de verdade antes de encerrarmos.' } },
      { key: 'dg', type: 'plan_downgrade', label: 'Alternativa / Retenção', subtitle: 'Pausa ou plano menor', dx: 640, dy: -20 },
      { key: 'lost', type: 'lead_lost', label: 'Cancelamento Concluído', subtitle: 'Tag motivo de saída', dx: 640, dy: 170 },
    ],
    edges: [
      { from: 'rf', to: 'q', label: 'Atender', conversionRate: 100 },
      { from: 'q', to: 'dg', label: 'Reverteu', conversionRate: 32 },
      { from: 'q', to: 'lost', label: 'Confirmou', conversionRate: 68 },
    ],
  },
  {
    id: 'dormant_reactivation',
    title: 'Reativação de Base Inativa (3 toques)',
    subtitle: 'Inativo → Oferta "Voltou?" → WhatsApp / E-mail → Reengajado',
    badgeType: 'lead_dormant',
    tag: 'Reativação',
    nodes: [
      { key: 'dm', type: 'lead_dormant', label: 'Lead Inativo (90d)', subtitle: 'Sem interação recente', dx: 0, dy: 60 },
      { key: 'wa', type: 'whatsapp_blast', label: 'Toque 1: Pergunta Curta', subtitle: 'Ainda busca esse resultado?', dx: 310, dy: 60 },
      { key: 'em', type: 'email_blast', label: 'Toque 2: Cupom Volta', subtitle: 'Condição exclusiva 48h', dx: 620, dy: 150 },
      { key: 'eng', type: 'lead_engaged', label: 'Lead Reengajado', subtitle: 'Voltou ao funil ativo', dx: 620, dy: -20 },
    ],
    edges: [
      { from: 'dm', to: 'wa', label: 'Reativar', conversionRate: 100 },
      { from: 'wa', to: 'eng', label: 'Respondeu', conversionRate: 22 },
      { from: 'wa', to: 'em', label: 'Silêncio', conversionRate: 78 },
    ],
  },
  {
    id: 'cold_to_mql_warmup',
    title: 'Aquecimento Frio → Morno → MQL',
    subtitle: 'Lead Frio → Conteúdo / Prova → Score → MQL',
    badgeType: 'lead_engaged',
    tag: 'Lifecycle',
    nodes: [
      { key: 'cold', type: 'lead_cold', label: 'Lead Capturado (Frio)', subtitle: 'Sem interação ainda', dx: 0, dy: 50 },
      { key: 'eng', type: 'lead_engaged', label: 'Lead Engajado (Morno)', subtitle: 'Abriu ou clicou', dx: 310, dy: 50 },
      { key: 'sc', type: 'score_trigger', label: 'Pontuação Mínima', subtitle: 'Soma score por ação', dx: 620, dy: 50 },
      { key: 'mql', type: 'lead_mql', label: 'MQL (Qualificado Mkt)', subtitle: 'Pronto p/ comercial', dx: 930, dy: 50 },
    ],
    edges: [
      { from: 'cold', to: 'eng', label: 'Interagiu', conversionRate: 48 },
      { from: 'eng', to: 'sc', label: 'Consumiu', conversionRate: 62 },
      { from: 'sc', to: 'mql', label: 'Bateu meta', conversionRate: 54 },
    ],
  },
  {
    id: 'objection_router_3way',
    title: 'Quebra de Objeções (Preço / Tempo / Confiança)',
    subtitle: 'Objeção → Rota personalizada → Prova / Parcelamento → Venda',
    badgeType: 'msg_objection',
    tag: 'WhatsApp',
    nodes: [
      { key: 'obj', type: 'msg_objection', label: 'Respondeu Objeção', subtitle: 'Caro, sem tempo ou dúvida', dx: 0, dy: 100 },
      { key: 'cond', type: 'condition_if', label: 'Tipo de Objeção', subtitle: 'Classifica resposta', dx: 310, dy: 100 },
      { key: 'dn', type: 'downsell', label: 'Preço → Parcelado/Downsell', subtitle: 'Facilita entrada', dx: 640, dy: -40 },
      { key: 'ask', type: 'msg_ask_later', label: 'Tempo → Resumo 2 min', subtitle: 'Agenda retomada', dx: 640, dy: 100 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Confiança → Prova Social', subtitle: 'Case + garantia', dx: 640, dy: 240 },
    ],
    edges: [
      { from: 'obj', to: 'cond', label: 'Analisar', conversionRate: 100 },
      { from: 'cond', to: 'dn', label: 'Preço', conversionRate: 40 },
      { from: 'cond', to: 'ask', label: 'Tempo', conversionRate: 30 },
      { from: 'cond', to: 'wa', label: 'Confiança', conversionRate: 30 },
    ],
  },
  {
    id: 'hot_reaction_fast_lane',
    title: 'Via Rápida (Áudio / Emoji / Salvou)',
    subtitle: 'Micro-reação positiva → Fila prioritária SLA 15m → Oferta',
    badgeType: 'msg_audio_media',
    tag: 'Micro-reação',
    nodes: [
      { key: 'aud', type: 'msg_audio_media', label: 'Sinal Quente (Áudio/Emoji)', subtitle: 'Alto engajamento real', dx: 0, dy: 50 },
      { key: 'sc', type: 'score_trigger', label: '+25 pts · Tag Quente', subtitle: 'Prioriza no CRM', dx: 310, dy: 50 },
      { key: 'q', type: 'support_queue', label: 'Fila Rápida (SLA 15m)', subtitle: 'Resposta personalizada', dx: 620, dy: 50, slaConfig: { maxMinutes: 15, alertEnabled: true, owner: 'SDR' } },
      { key: 'sql', type: 'lead_sql', label: 'SQL / Oportunidade', subtitle: 'Pronto p/ proposta', dx: 930, dy: 50 },
    ],
    edges: [
      { from: 'aud', to: 'sc', label: 'Pontuar', conversionRate: 100 },
      { from: 'sc', to: 'q', label: 'Priorizar', conversionRate: 100 },
      { from: 'q', to: 'sql', label: 'Avançou', conversionRate: 64 },
    ],
  },
  {
    id: 'wa_tick_health_monitor',
    title: 'Monitor de Entrega (1 Tick → 2 Ticks → Leitura)',
    subtitle: 'Enviado → Entregue → Leu → Fallback se travar',
    badgeType: 'msg_delivered',
    tag: 'Micro-reação',
    nodes: [
      { key: 's1', type: 'msg_sent', label: 'Enviado (1 Tick)', subtitle: 'Saiu do servidor', dx: 0, dy: 60 },
      { key: 's2', type: 'msg_delivered', label: 'Entregue (2 Ticks)', subtitle: 'Chegou no celular', dx: 310, dy: 60 },
      { key: 'rd', type: 'wa_read', label: 'Lido (Tick Azul)', subtitle: 'Engajamento confirmado', dx: 620, dy: -20 },
      { key: 'fl', type: 'sms_push', label: 'Timeout → SMS', subtitle: 'Se não entregar em 6h', dx: 620, dy: 160 },
    ],
    edges: [
      { from: 's1', to: 's2', label: 'Chegou', conversionRate: 92 },
      { from: 's2', to: 'rd', label: 'Abriu', conversionRate: 78 },
      { from: 's2', to: 'fl', label: 'Travou 6h', conversionRate: 22 },
    ],
  },
  {
    id: 'split_ab_experiment',
    title: 'Teste A/B (Split 50/50)',
    subtitle: 'Split → Variante A vs Variante B → Conversão vencedora',
    badgeType: 'split_ab',
    tag: 'Otimização',
    nodes: [
      { key: 'sp', type: 'split_ab', label: 'Teste A/B (50% / 50%)', subtitle: 'Divide tráfego igual', dx: 0, dy: 80 },
      { key: 'va', type: 'landing', label: 'Variante A (Controle)', subtitle: 'Headline / copy atual', dx: 320, dy: -20 },
      { key: 'vb', type: 'vsl', label: 'Variante B (Hipótese)', subtitle: 'Nova abordagem', dx: 320, dy: 170 },
      { key: 'chk', type: 'checkout', label: 'Checkout Unificado', subtitle: 'Mede vencedora em R$', dx: 660, dy: 80 },
    ],
    edges: [
      { from: 'sp', to: 'va', label: '50% A', conversionRate: 50 },
      { from: 'sp', to: 'vb', label: '50% B', conversionRate: 50 },
      { from: 'va', to: 'chk', label: 'Conv. A', conversionRate: 18 },
      { from: 'vb', to: 'chk', label: 'Conv. B', conversionRate: 24 },
    ],
  },
  {
    id: 'offer_lot_urgency_push',
    title: 'Virada de Lote (Urgência 24h)',
    subtitle: 'Virada de Lote → Grupo + WA + E-mail → Checkout',
    badgeType: 'offer_lot_change',
    tag: 'Oferta',
    nodes: [
      { key: 'lot', type: 'offer_lot_change', label: 'Virada de Lote', subtitle: 'Aumento de preço programado', dx: 0, dy: 80, offerState: { status: 'lot_2', fallbackAction: 'waitlist' } },
      { key: 'grp', type: 'whatsapp_group', label: 'Aviso Grupo VIP', subtitle: 'Últimas vagas do lote', dx: 320, dy: -30 },
      { key: 'em', type: 'email_blast', label: 'E-mail Última Chamada', subtitle: 'Contador regressivo', dx: 320, dy: 170 },
      { key: 'chk', type: 'checkout', label: 'Checkout Preço Atual', subtitle: 'Antes da virada', dx: 650, dy: 80 },
    ],
    edges: [
      { from: 'lot', to: 'grp', label: 'VIP', conversionRate: 60 },
      { from: 'lot', to: 'em', label: 'Lista', conversionRate: 40 },
      { from: 'grp', to: 'chk', label: 'Clicou', conversionRate: 38 },
      { from: 'em', to: 'chk', label: 'Clicou', conversionRate: 18 },
    ],
  },
  {
    id: 'offer_soldout_planb',
    title: 'Oferta Esgotada → Plano B Automático',
    subtitle: 'Esgotou → Lista de Espera / Downsell / Comercial',
    badgeType: 'offer_sold_out',
    tag: 'Oferta',
    nodes: [
      { key: 'so', type: 'offer_sold_out', label: 'Oferta Esgotada', subtitle: 'Vagas zeradas', dx: 0, dy: 80, offerState: { status: 'sold_out', fallbackAction: 'waitlist' } },
      { key: 'wl', type: 'optin', label: 'Lista de Espera', subtitle: 'Próxima turma', dx: 330, dy: -30 },
      { key: 'dn', type: 'downsell', label: 'Downsell Disponível', subtitle: 'Alternativa imediata', dx: 330, dy: 100 },
      { key: 'q', type: 'support_queue', label: 'Fila Comercial VIP', subtitle: 'Encaixe manual', dx: 330, dy: 230 },
    ],
    edges: [
      { from: 'so', to: 'wl', label: 'Prioridade', conversionRate: 52 },
      { from: 'so', to: 'dn', label: 'Alternativa', conversionRate: 30 },
      { from: 'so', to: 'q', label: 'Encaixe VIP', conversionRate: 18 },
    ],
  },
  {
    id: 'coupon_expired_lastcall',
    title: 'Cupom Expirado → Última Chance 4h',
    subtitle: 'Expirou → Aviso 4h → Condição alternativa ou Preço cheio',
    badgeType: 'coupon_expired',
    tag: 'Oferta',
    nodes: [
      { key: 'cp', type: 'coupon_expired', label: 'Cupom Expirado', subtitle: 'Desconto encerrou', dx: 0, dy: 60 },
      { key: 'wa', type: 'whatsapp_flow', label: 'Exceção 4h (1:1)', subtitle: 'Última chance p/ quem pediu', dx: 320, dy: 60, slaConfig: { maxMinutes: 240, alertEnabled: true, owner: 'Comercial' } },
      { key: 'chk', type: 'checkout', label: 'Checkout Preço Cheio', subtitle: 'Sem cupom ativo', dx: 640, dy: 60 },
    ],
    edges: [
      { from: 'cp', to: 'wa', label: 'Acionar', conversionRate: 100 },
      { from: 'wa', to: 'chk', label: 'Avançou', conversionRate: 32 },
    ],
  },
  {
    id: 'webhook_crm_automation',
    title: 'Automação Webhook → Tag → Notificação',
    subtitle: 'Evento API → Condição → Tag CRM → Webhook Saída',
    badgeType: 'webhook_source',
    tag: 'Automação',
    nodes: [
      { key: 'in', type: 'webhook_source', label: 'Webhook / API Entrada', subtitle: 'Sinal externo', dx: 0, dy: 60 },
      { key: 'cond', type: 'condition_if', label: 'Filtrar Evento', subtitle: 'Regra de roteamento', dx: 310, dy: 60 },
      { key: 'tag', type: 'crm_tag', label: 'Tag / Pipeline CRM', subtitle: 'Atualiza status', dx: 620, dy: 0 },
      { key: 'out', type: 'webhook_out', label: 'Notificar Time / Sistema', subtitle: 'Slack / ERP / WhatsApp', dx: 620, dy: 160 },
    ],
    edges: [
      { from: 'in', to: 'cond', label: 'Payload', conversionRate: 100 },
      { from: 'cond', to: 'tag', label: 'Atualizar', conversionRate: 100 },
      { from: 'cond', to: 'out', label: 'Alertar', conversionRate: 100 },
    ],
  },
  {
    id: 'spam_block_health_guard',
    title: 'Blindagem de Chip (Bloqueio / Spam)',
    subtitle: 'Bloqueio ou Spam → Supressão → Alerta Crítico → Fallback E-mail',
    badgeType: 'msg_spam',
    tag: 'Entregabilidade',
    nodes: [
      { key: 'sp', type: 'msg_spam', label: 'Bloqueio / Spam', subtitle: 'Risco de banimento', dx: 0, dy: 60 },
      { key: 'out', type: 'opt_out', label: 'Supressão Imediata', subtitle: 'Para disparos na hora', dx: 310, dy: 0 },
      { key: 'wh', type: 'webhook_out', label: 'Alerta Crítico Chip', subtitle: 'Auditar copy/cadência', dx: 310, dy: 160 },
      { key: 'em', type: 'email_blast', label: 'Mover p/ Canal E-mail', subtitle: 'Mantém contato seguro', dx: 640, dy: 0 },
    ],
    edges: [
      { from: 'sp', to: 'out', label: 'Bloquear', conversionRate: 100 },
      { from: 'sp', to: 'wh', label: 'Alertar', conversionRate: 100 },
      { from: 'out', to: 'em', label: 'Contingência', conversionRate: 40 },
    ],
  },
  {
    id: 'opportunity_active_close',
    title: 'Oportunidade → Follow-up → Ganho / Perdido',
    subtitle: 'Negociação → Follow-up Ativo → Fechado ou Reengajar',
    badgeType: 'lead_opportunity',
    tag: 'Comercial',
    nodes: [
      { key: 'opp', type: 'lead_opportunity', label: 'Oportunidade / Negociação', subtitle: 'Recebeu checkout/proposta', dx: 0, dy: 60 },
      { key: 'fu', type: 'followup_active', label: 'Follow-up Ativo', subtitle: 'Cadência D+1 / D+3 / D+5', dx: 320, dy: 60, slaConfig: { maxMinutes: 1440, alertEnabled: true, owner: 'Closer' } },
      { key: 'won', type: 'contract_won', label: 'Ganho (Fechado)', subtitle: 'Inicia onboarding', dx: 650, dy: -20 },
      { key: 'lost', type: 'lead_lost', label: 'Perdido (Reengajar 60d)', subtitle: 'Registrar motivo', dx: 650, dy: 160 },
    ],
    edges: [
      { from: 'opp', to: 'fu', label: 'Acompanhar', conversionRate: 100 },
      { from: 'fu', to: 'won', label: 'Fechou', conversionRate: 38 },
      { from: 'fu', to: 'lost', label: 'Perdeu', conversionRate: 62 },
    ],
  },
  {
    id: 'mrr_churn_prevention',
    title: 'Prevenção de Churn (MRR & Downgrade)',
    subtitle: 'Assinatura MRR → Check-in D+30 → Upgrade VIP ou Retenção',
    badgeType: 'subscription_mrr',
    tag: 'Recorrência',
    nodes: [
      { key: 'mrr', type: 'subscription_mrr', label: 'Assinatura / MRR', subtitle: 'Receita recorrente', dx: 0, dy: 60 },
      { key: 'wt', type: 'wait_delay', label: 'Check-in D+30', subtitle: 'Mede uso e satisfação', dx: 310, dy: 60 },
      { key: 'vip', type: 'customer_vip', label: 'Upgrade Anual / VIP', subtitle: 'Cliente engajado', dx: 630, dy: -20 },
      { key: 'dg', type: 'plan_downgrade', label: 'Plano Retenção / Pausa', subtitle: 'Evita cancelamento', dx: 630, dy: 160 },
    ],
    edges: [
      { from: 'mrr', to: 'wt', label: 'Acompanhar', conversionRate: 100 },
      { from: 'wt', to: 'vip', label: 'Satisfeito', conversionRate: 28 },
      { from: 'wt', to: 'dg', label: 'Em risco', conversionRate: 18 },
    ],
  },
  {
    id: 'lead_lost_winback',
    title: 'Win-back (Reengajamento 30/60d)',
    subtitle: 'Perdido → Delay 30d → Nova abordagem → Reativado',
    badgeType: 'lead_lost',
    tag: 'Reativação',
    nodes: [
      { key: 'lost', type: 'lead_lost', label: 'Lead Perdido', subtitle: 'Motivo registrado', dx: 0, dy: 60 },
      { key: 'wt', type: 'wait_delay', label: 'Aguardar 30 dias', subtitle: 'Respiro comercial', dx: 310, dy: 60 },
      { key: 'wa', type: 'whatsapp_blast', label: 'Nova Oferta / Novidade', subtitle: 'Voltou a fazer sentido?', dx: 620, dy: 60 },
      { key: 'eng', type: 'lead_engaged', label: 'Retomou Conversa', subtitle: 'Volta p/ pipeline', dx: 930, dy: 60 },
    ],
    edges: [
      { from: 'lost', to: 'wt', label: 'Agendar', conversionRate: 100 },
      { from: 'wt', to: 'wa', label: '30d depois', conversionRate: 100 },
      { from: 'wa', to: 'eng', label: 'Interesse', conversionRate: 16 },
    ],
  },
  {
    id: 'wait_check_split_route',
    title: 'Aguardar + Condição + Roteamento',
    subtitle: 'Delay → Se/Então → Ação Positiva ou Plano B',
    badgeType: 'condition_if',
    tag: 'Lógica',
    nodes: [
      { key: 'wt', type: 'wait_delay', label: 'Aguardar Janela', subtitle: 'Ex: 2h, 24h ou D+3', dx: 0, dy: 60 },
      { key: 'cd', type: 'condition_if', label: 'Condição (Se / Então)', subtitle: 'Checa tag ou ação', dx: 310, dy: 60 },
      { key: 'ok', type: 'crm_tag', label: 'Avançar / Tag Sim', subtitle: 'Rota principal', dx: 620, dy: -20 },
      { key: 'no', type: 'followup_active', label: 'Plano B / Follow-up', subtitle: 'Rota alternativa', dx: 620, dy: 160 },
    ],
    edges: [
      { from: 'wt', to: 'cd', label: 'Checar', conversionRate: 100 },
      { from: 'cd', to: 'ok', label: 'Sim', conversionRate: 52 },
      { from: 'cd', to: 'no', label: 'Não', conversionRate: 48 },
    ],
  },
  {
    id: 'ask_later_scheduled_return',
    title: 'Pediu p/ Falar Depois → Retomada',
    subtitle: 'Adiamento → Delay agendado → Retomada gentil SLA',
    badgeType: 'msg_ask_later',
    tag: 'Cadência',
    nodes: [
      { key: 'ask', type: 'msg_ask_later', label: 'Pediu p/ Falar Depois', subtitle: 'Registrar data combinada', dx: 0, dy: 60 },
      { key: 'wt', type: 'wait_delay', label: 'Aguardar Data Combinada', subtitle: 'Ex: próxima semana', dx: 310, dy: 60 },
      {
        key: 'wa',
        type: 'whatsapp_flow',
        label: 'Retomada Combinada',
        subtitle: 'Lembra exatamente o que combinou',
        dx: 620,
        dy: 60,
        slaConfig: { maxMinutes: 120, alertEnabled: true, owner: 'SDR', playbookScript: 'Oi {{nome}}, como combinamos na semana passada, passei aqui rapidinho para retomarmos nossa conversa!' },
      },
    ],
    edges: [
      { from: 'ask', to: 'wt', label: 'Agendar', conversionRate: 100 },
      { from: 'wt', to: 'wa', label: 'No dia', conversionRate: 100 },
    ],
  },
  {
    id: 'sla_queue_distribution',
    title: 'Fila SLA → Atendimento → SQL',
    subtitle: 'Aguardando Fila → Alerta SLA → Conversa 1:1 → SQL',
    badgeType: 'support_queue',
    tag: 'Comercial',
    nodes: [
      { key: 'q', type: 'support_queue', label: 'Fila de Atendimento', subtitle: 'Distribui p/ SDR livre', dx: 0, dy: 60, slaConfig: { maxMinutes: 15, alertEnabled: true, owner: 'SDR' } },
      { key: 'wa', type: 'whatsapp_flow', label: 'Primeiro Atendimento', subtitle: 'Abertura consultiva', dx: 310, dy: 60 },
      { key: 'sql', type: 'lead_sql', label: 'Qualificado (SQL)', subtitle: 'Avança p/ venda', dx: 630, dy: 60 },
    ],
    edges: [
      { from: 'q', to: 'wa', label: 'Assumiu', conversionRate: 92 },
      { from: 'wa', to: 'sql', label: 'Qualificou', conversionRate: 48 },
    ],
  },
  {
    id: 'vip_referral_loop',
    title: 'Loop VIP de Indicação & Mentoria',
    subtitle: 'VIP → Benefício Indicação → Novo Lead → Upsell Mentoria',
    badgeType: 'customer_vip',
    tag: 'Retenção',
    nodes: [
      { key: 'vip', type: 'customer_vip', label: 'Cliente VIP', subtitle: 'Alta satisfação / LTV', dx: 0, dy: 60 },
      { key: 'aff', type: 'affiliate', label: 'Convite Indicação Premiada', subtitle: 'Link único rastreado', dx: 310, dy: -20 },
      { key: 'app', type: 'application', label: 'Convite Mentoria / High-Ticket', subtitle: 'Próximo nível', dx: 310, dy: 160 },
      { key: 'won', type: 'contract_won', label: 'Novo Contrato / Renovação', subtitle: 'Crescimento composto', dx: 650, dy: 60 },
    ],
    edges: [
      { from: 'vip', to: 'aff', label: 'Indicar', conversionRate: 36 },
      { from: 'vip', to: 'app', label: 'Evoluir', conversionRate: 22 },
      { from: 'aff', to: 'won', label: 'Converteu', conversionRate: 28 },
      { from: 'app', to: 'won', label: 'Fechou', conversionRate: 32 },
    ],
  },
  {
    id: 'anonymous_remarketing_capture',
    title: 'Visitante Anônimo → Remarketing → Captura',
    subtitle: 'Anônimo → Pixel / Meta → Quiz ou Opt-in → Lead Frio',
    badgeType: 'lead_anonymous',
    tag: 'Aquisição',
    nodes: [
      { key: 'an', type: 'lead_anonymous', label: 'Visitante Anônimo', subtitle: 'Ainda sem dados', dx: 0, dy: 60 },
      { key: 'ad', type: 'meta_ads', label: 'Remarketing 7d', subtitle: 'Criativo prova social', dx: 310, dy: 60 },
      { key: 'opt', type: 'optin', label: 'Captura / Quiz', subtitle: 'Troca contato por valor', dx: 620, dy: 60 },
      { key: 'cold', type: 'lead_cold', label: 'Lead Capturado (Frio)', subtitle: 'Entra na base', dx: 930, dy: 60 },
    ],
    edges: [
      { from: 'an', to: 'ad', label: 'Retarget', conversionRate: 100 },
      { from: 'ad', to: 'opt', label: 'Retornou', conversionRate: 18 },
      { from: 'opt', to: 'cold', label: 'Cadastrou', conversionRate: 36 },
    ],
  },
];

// ===========================================================================
// MAPEAMENTO COMPLETO 100% — TODOS OS 94 NodeTypeId COM OPÇÕES DE FLUXO
// ===========================================================================
export const NODE_FLOW_RECOMMENDATIONS: Record<NodeTypeId, string[]> = {
  // 1. Disparo WhatsApp & Ciclo Completo Conversacional (13)
  audience_segment: ['wa_blast_full_cycle', 'email_resend_fallback', 'split_ab_experiment'],
  whatsapp_blast: ['wa_blast_full_cycle', 'delivery_fallback_omnichannel', 'split_ab_experiment'],
  whatsapp_group: ['wa_group_launch_warmup', 'offer_lot_urgency_push', 'wa_blast_full_cycle'],
  whatsapp_flow: ['wa_1to1_assisted_close', 'objection_router_3way', 'sdr_qualification_call'],
  wa_read: ['followup_cadence_137', 'wa_link_to_checkout', 'cold_to_mql_warmup'],
  wa_link_click: ['wa_link_to_checkout', 'meta_vsl_checkout', 'wa_1to1_assisted_close'],
  wa_reply: ['wa_1to1_assisted_close', 'sla_queue_distribution', 'objection_router_3way'],
  wa_no_reply: ['followup_cadence_137', 'voice_drop_reactivation', 'dormant_reactivation'],
  delivery_failed: ['delivery_fallback_omnichannel', 'optout_lgpd_suppression', 'email_resend_fallback'],
  opt_out: ['optout_lgpd_suppression', 'spam_block_health_guard'],
  pix_generated: ['pix_recovery_3', 'wa_1to1_assisted_close', 'checkout_abandon_3touch'],
  assisted_sale: ['post_purchase_vip', 'contract_onboarding_referral', 'vip_referral_loop'],
  pix_expired: ['pix_recovery_3', 'checkout_full_value_ladder', 'dormant_reactivation'],

  // 2. Fontes de Tráfego & Mensageria (17)
  meta_ads: ['meta_vsl_checkout', 'presell_quiz_whatsapp', 'wa_group_launch_warmup'],
  manychat_dm: ['manychat_dm_to_offer', 'presell_quiz_whatsapp', 'wa_1to1_assisted_close'],
  direct_social: ['manychat_dm_to_offer', 'optin_magnet_nurture', 'presell_quiz_whatsapp'],
  influencer_collab: ['meta_vsl_checkout', 'wa_group_launch_warmup', 'checkout_full_value_ladder'],
  native_ads: ['presell_quiz_whatsapp', 'application_routing_ht', 'meta_vsl_checkout'],
  qr_offline: ['wa_group_launch_warmup', 'wa_1to1_assisted_close', 'optin_magnet_nurture'],
  google_ads: ['meta_vsl_checkout', 'application_routing_ht', 'ecommerce_cart_abandon'],
  tiktok_ads: ['presell_quiz_whatsapp', 'meta_vsl_checkout', 'ecommerce_cart_abandon'],
  youtube_ads: ['meta_vsl_checkout', 'webinar_full_flow', 'optin_magnet_nurture'],
  seo_organic: ['optin_magnet_nurture', 'presell_quiz_whatsapp', 'meta_vsl_checkout'],
  email_blast: ['email_resend_fallback', 'checkout_abandon_3touch', 'dormant_reactivation'],
  email_sequence: ['optin_magnet_nurture', 'email_resend_fallback', 'cold_to_mql_warmup'],
  email_resend_unopened: ['email_resend_fallback', 'delivery_fallback_omnichannel', 'spam_block_health_guard'],
  sms_push: ['checkout_abandon_3touch', 'booking_anti_noshow', 'delivery_fallback_omnichannel'],
  voice_drop: ['voice_drop_reactivation', 'dormant_reactivation', 'noshow_rescue'],
  affiliate: ['meta_vsl_checkout', 'checkout_full_value_ladder', 'vip_referral_loop'],
  webhook_source: ['webhook_crm_automation', 'wa_1to1_assisted_close', 'sla_queue_distribution'],

  // 3. Páginas & Ofertas (17)
  optin: ['optin_magnet_nurture', 'wa_group_launch_warmup', 'cold_to_mql_warmup'],
  presell: ['presell_quiz_whatsapp', 'meta_vsl_checkout', 'split_ab_experiment'],
  quiz_interactive: ['presell_quiz_whatsapp', 'application_routing_ht', 'cold_to_mql_warmup'],
  vsl: ['meta_vsl_checkout', 'checkout_full_value_ladder', 'split_ab_experiment'],
  landing: ['checkout_full_value_ladder', 'booking_anti_noshow', 'split_ab_experiment'],
  vip_group_page: ['wa_group_launch_warmup', 'offer_lot_urgency_push', 'webinar_full_flow'],
  calendar_booking: ['booking_anti_noshow', 'noshow_rescue', 'closer_proposal_followup'],
  ecommerce_cart: ['ecommerce_cart_abandon', 'checkout_full_value_ladder', 'checkout_abandon_3touch'],
  webinar_reg: ['webinar_full_flow', 'wa_group_launch_warmup', 'booking_anti_noshow'],
  webinar_live: ['webinar_full_flow', 'checkout_full_value_ladder', 'offer_lot_urgency_push'],
  checkout: ['checkout_full_value_ladder', 'pix_recovery_3', 'card_declined_rescue'],
  order_bump: ['checkout_full_value_ladder', 'post_purchase_vip'],
  upsell: ['post_purchase_vip', 'checkout_full_value_ladder', 'vip_referral_loop'],
  downsell: ['post_purchase_vip', 'checkout_full_value_ladder', 'wa_1to1_assisted_close'],
  thank_you: ['post_purchase_vip', 'wa_group_launch_warmup', 'vip_referral_loop'],
  members_area: ['post_purchase_vip', 'contract_onboarding_referral', 'mrr_churn_prevention'],
  application: ['application_routing_ht', 'sdr_qualification_call', 'booking_anti_noshow'],

  // 4. Condições, Reações & Eventos (10)
  condition_if: ['wait_check_split_route', 'objection_router_3way', 'webhook_crm_automation'],
  split_ab: ['split_ab_experiment', 'wait_check_split_route', 'meta_vsl_checkout'],
  wait_delay: ['wait_check_split_route', 'followup_cadence_137', 'ask_later_scheduled_return'],
  form_submit: ['cold_to_mql_warmup', 'sla_queue_distribution', 'optin_magnet_nurture'],
  add_to_cart: ['checkout_abandon_3touch', 'pix_recovery_3', 'card_declined_rescue'],
  checkout_abandon: ['checkout_abandon_3touch', 'pix_recovery_3', 'wa_1to1_assisted_close'],
  card_declined: ['card_declined_rescue', 'pix_recovery_3', 'checkout_abandon_3touch'],
  video_retention: ['meta_vsl_checkout', 'wa_1to1_assisted_close', 'cold_to_mql_warmup'],
  crm_tag: ['webhook_crm_automation', 'cold_to_mql_warmup', 'optout_lgpd_suppression'],
  webhook_out: ['webhook_crm_automation', 'sla_queue_distribution', 'optout_lgpd_suppression'],

  // 5. Comercial High-Ticket (5)
  sdr_call: ['sdr_qualification_call', 'booking_anti_noshow', 'followup_cadence_137'],
  closer_meeting: ['closer_proposal_followup', 'noshow_rescue', 'opportunity_active_close'],
  no_show: ['noshow_rescue', 'booking_anti_noshow', 'voice_drop_reactivation'],
  proposal: ['closer_proposal_followup', 'opportunity_active_close', 'objection_router_3way'],
  contract_won: ['contract_onboarding_referral', 'vip_referral_loop', 'post_purchase_vip'],

  // 6. Resultados Finais (4)
  purchase: ['post_purchase_vip', 'vip_referral_loop', 'mrr_churn_prevention'],
  subscription_mrr: ['mrr_churn_prevention', 'subscription_dunning_rescue', 'vip_referral_loop'],
  refund_chargeback: ['refund_retention_flow', 'mrr_churn_prevention', 'lead_lost_winback'],
  lead_lost: ['lead_lost_winback', 'dormant_reactivation', 'followup_cadence_137'],

  // 7. Ciclo de Vida do Lead (9)
  lead_anonymous: ['anonymous_remarketing_capture', 'presell_quiz_whatsapp', 'meta_vsl_checkout'],
  lead_cold: ['cold_to_mql_warmup', 'optin_magnet_nurture', 'wa_blast_full_cycle'],
  lead_engaged: ['cold_to_mql_warmup', 'wa_link_to_checkout', 'sdr_qualification_call'],
  lead_mql: ['sdr_qualification_call', 'application_routing_ht', 'booking_anti_noshow'],
  lead_sql: ['booking_anti_noshow', 'closer_proposal_followup', 'opportunity_active_close'],
  lead_opportunity: ['opportunity_active_close', 'closer_proposal_followup', 'wa_1to1_assisted_close'],
  customer_active: ['post_purchase_vip', 'mrr_churn_prevention', 'vip_referral_loop'],
  customer_vip: ['vip_referral_loop', 'contract_onboarding_referral', 'post_purchase_vip'],
  lead_dormant: ['dormant_reactivation', 'voice_drop_reactivation', 'lead_lost_winback'],

  // 8. Reações & Micro-Interações (10)
  msg_sent: ['wa_tick_health_monitor', 'delivery_fallback_omnichannel'],
  msg_delivered: ['wa_tick_health_monitor', 'followup_cadence_137', 'wa_link_to_checkout'],
  msg_audio_media: ['hot_reaction_fast_lane', 'wa_1to1_assisted_close', 'sla_queue_distribution'],
  msg_emoji_positive: ['hot_reaction_fast_lane', 'wa_link_to_checkout', 'wa_1to1_assisted_close'],
  msg_saved_contact: ['hot_reaction_fast_lane', 'wa_group_launch_warmup', 'vip_referral_loop'],
  msg_typing: ['sla_queue_distribution', 'wa_1to1_assisted_close', 'followup_cadence_137'],
  msg_ask_later: ['ask_later_scheduled_return', 'followup_cadence_137', 'dormant_reactivation'],
  msg_objection: ['objection_router_3way', 'wa_1to1_assisted_close', 'opportunity_active_close'],
  msg_blocked: ['spam_block_health_guard', 'optout_lgpd_suppression', 'delivery_fallback_omnichannel'],
  msg_spam: ['spam_block_health_guard', 'optout_lgpd_suppression'],

  // 9. Financeiro & Carrinho Extras (1)
  subscription_overdue: ['subscription_dunning_rescue', 'mrr_churn_prevention', 'card_declined_rescue'],

  // 10. Comercial & Atendimento Extras (3)
  support_queue: ['sla_queue_distribution', 'noshow_rescue', 'refund_retention_flow'],
  meeting_showup: ['closer_proposal_followup', 'opportunity_active_close', 'contract_onboarding_referral'],
  followup_active: ['followup_cadence_137', 'opportunity_active_close', 'dormant_reactivation'],

  // 11. Lógica, Score & Gatilhos de Produto/Oferta (5)
  score_trigger: ['cold_to_mql_warmup', 'application_routing_ht', 'hot_reaction_fast_lane'],
  offer_lot_change: ['offer_lot_urgency_push', 'wa_group_launch_warmup', 'offer_soldout_planb'],
  offer_sold_out: ['offer_soldout_planb', 'offer_lot_urgency_push', 'dormant_reactivation'],
  coupon_expired: ['coupon_expired_lastcall', 'offer_lot_urgency_push', 'checkout_abandon_3touch'],
  plan_downgrade: ['mrr_churn_prevention', 'refund_retention_flow', 'subscription_dunning_rescue'],

  // 12. Automação Ativa (Maestro) — Blocos Lego (4)
  auto_trigger: ['webhook_crm_automation', 'checkout_abandon_3touch', 'sla_queue_distribution'],
  auto_wait: ['wait_check_split_route', 'followup_cadence_137', 'checkout_abandon_3touch'],
  auto_condition: ['wait_check_split_route', 'objection_router_3way', 'webhook_crm_automation'],
  auto_action: ['webhook_crm_automation', 'sla_queue_distribution', 'optout_lgpd_suppression'],

  // Recomendações dos 158 nós estendidos de mercado
  ...EXTENDED_NODE_FLOW_RECOMMENDATIONS,
};

const CUSTOM_BLOCKS_STORAGE_KEY = 'vektorfunnel.custom_blocks.v1';

export function loadCustomFunnelBlocks(): FunnelBlockTemplate[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_BLOCKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((b): b is FunnelBlockTemplate => Boolean(b && b.id && b.title && Array.isArray(b.nodes)))
      .map((b) => ({ ...b, isCustom: true }));
  } catch {
    return [];
  }
}

export function saveCustomFunnelBlock(block: FunnelBlockTemplate): FunnelBlockTemplate[] {
  const existing = loadCustomFunnelBlocks().filter((b) => b.id !== block.id);
  const next = [{ ...block, isCustom: true, createdAt: block.createdAt ?? new Date().toISOString() }, ...existing];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOM_BLOCKS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  return next;
}

export function deleteCustomFunnelBlock(blockId: string): FunnelBlockTemplate[] {
  const next = loadCustomFunnelBlocks().filter((b) => b.id !== blockId);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOM_BLOCKS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function replaceCustomFunnelBlocksCache(blocks: FunnelBlockTemplate[]): FunnelBlockTemplate[] {
  const normalized = blocks
    .filter((b): b is FunnelBlockTemplate => Boolean(b && b.id && b.title && Array.isArray(b.nodes)))
    .map((b) => ({ ...b, isCustom: true }));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOM_BLOCKS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore quota errors
    }
  }
  return normalized;
}

export function buildCustomBlockFromSelection(
  title: string,
  subtitle: string,
  tag: string,
  nodes: FunnelNode[],
  edges: FunnelEdge[],
): FunnelBlockTemplate | null {
  if (nodes.length === 0) return null;
  const minX = Math.min(...nodes.map((n) => n.x));
  const minY = Math.min(...nodes.map((n) => n.y));
  const keyById = new Map<string, string>();
  const idSet = new Set(nodes.map((n) => n.id));

  const templateNodes: FunnelBlockTemplateNode[] = nodes.map((n, idx) => {
    const key = `k${idx}`;
    keyById.set(n.id, key);
    return {
      key,
      type: n.type,
      label: n.label,
      subtitle: n.subtitle,
      dx: Math.round(n.x - minX),
      dy: Math.round(n.y - minY),
      defaultConversionRate: n.metrics.conversionRate,
      slaConfig: n.slaConfig ? { ...n.slaConfig } : undefined,
      offerState: n.offerState ? { ...n.offerState } : undefined,
    };
  });

  const templateEdges: FunnelBlockTemplateEdge[] = edges
    .filter((e) => idSet.has(e.source) && idSet.has(e.target))
    .map((e) => ({
      from: keyById.get(e.source)!,
      to: keyById.get(e.target)!,
      label: e.label,
      conversionRate: e.conversionRate,
    }));

  const root = [...nodes].sort((a, b) => a.x - b.x)[0];
  return {
    id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: title.trim() || 'Meu fluxo salvo',
    subtitle: subtitle.trim() || `${templateNodes.length} etapas · ${templateEdges.length} conexões`,
    badgeType: root?.type ?? 'whatsapp_flow',
    tag: tag.trim() || 'Meu Modelo',
    isCustom: true,
    createdAt: new Date().toISOString(),
    nodes: templateNodes,
    edges: templateEdges,
  };
}

export function getBlockStats(blk: FunnelBlockTemplate): {
  cards: number;
  decisions: number;
  hasSla: boolean;
  hasOfferState: boolean;
} {
  const decisions = blk.nodes.filter(
    (n) => n.type === 'condition_if' || n.type === 'split_ab' || n.type === 'score_trigger',
  ).length;
  const hasSla = blk.nodes.some((n) => Boolean(n.slaConfig?.alertEnabled || n.slaConfig?.playbookScript));
  const hasOfferState = blk.nodes.some((n) => Boolean(n.offerState));
  return { cards: blk.nodes.length, decisions, hasSla, hasOfferState };
}

export function getRecommendedBlocksForNode(
  nodeType: NodeTypeId,
  customBlocks: FunnelBlockTemplate[] = [],
): FunnelBlockTemplate[] {
  const allById = new Map<string, FunnelBlockTemplate>();
  for (const b of FUNNEL_BLOCKS) allById.set(b.id, b);
  for (const b of customBlocks) allById.set(b.id, b);

  const ids = NODE_FLOW_RECOMMENDATIONS[nodeType] ?? [];
  const seen = new Set<string>();
  const out: FunnelBlockTemplate[] = [];
  for (const id of ids) {
    const found = allById.get(id);
    if (found && !seen.has(found.id)) {
      seen.add(found.id);
      out.push(found);
    }
  }
  return out;
}

export function instantiateFunnelBlock(
  blockId: string,
  originX: number,
  originY: number,
  customBlocks: FunnelBlockTemplate[] = [],
): { nodes: FunnelNode[]; edges: FunnelEdge[] } | null {
  const tpl =
    FUNNEL_BLOCKS.find((b) => b.id === blockId) ??
    customBlocks.find((b) => b.id === blockId);
  if (!tpl) return null;

  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const idByKey = new Map<string, string>();
  const typeByKey = new Map<string, NodeTypeId>();

  const nodes: FunnelNode[] = tpl.nodes.map((tn, idx) => {
    const id = `n-blk-${suffix}-${idx}`;
    idByKey.set(tn.key, id);
    typeByKey.set(tn.key, tn.type);
    const cat = catalogMap.get(tn.type);
    return {
      id,
      type: tn.type,
      category: cat?.category ?? 'action',
      label: tn.label,
      subtitle: tn.subtitle ?? cat?.shortDesc,
      x: Math.round(originX + tn.dx),
      y: Math.round(originY + tn.dy),
      metrics: {
        visitors: 0,
        conversions: 0,
        conversionRate: tn.defaultConversionRate ?? cat?.defaultConversionRate ?? 50,
        cost: 0,
        revenue: 0,
      },
      slaConfig: tn.slaConfig ? { ...tn.slaConfig } : undefined,
      offerState: tn.offerState ? { ...tn.offerState } : undefined,
    };
  });

  const edges: FunnelEdge[] = tpl.edges
    .map((te, idx) => {
      const source = idByKey.get(te.from);
      const target = idByKey.get(te.to);
      const srcType = typeByKey.get(te.from);
      const dstType = typeByKey.get(te.to);
      if (!source || !target || !srcType || !dstType) return null;
      return {
        id: `e-blk-${suffix}-${idx}`,
        source,
        target,
        label: te.label,
        conversionRate: te.conversionRate,
        volume: 0,
        edgeKind: inferEdgeKind(srcType, dstType),
      } as FunnelEdge;
    })
    .filter((e): e is FunnelEdge => Boolean(e));

  return { nodes, edges };
}

/**
 * Insere um bloco conectado a um nó existente:
 * - Se o primeiro nó do bloco tem o mesmo `type` do nó de origem, ele NÃO duplica o card
 *   de origem: reaproveita o nó real e puxa as setas de saída diretamente dele.
 * - Caso contrário, cria todos os nós do bloco e conecta a origem à entrada do bloco.
 * - Desloca verticalmente caso o retângulo do novo bloco colida com cards vizinhos.
 */
export function instantiateBlockConnectedToNode(
  blockId: string,
  sourceNode: FunnelNode,
  existingNodes: FunnelNode[],
  customBlocks: FunnelBlockTemplate[] = [],
): { nodes: FunnelNode[]; edges: FunnelEdge[] } | null {
  const tpl =
    FUNNEL_BLOCKS.find((b) => b.id === blockId) ??
    customBlocks.find((b) => b.id === blockId);
  if (!tpl || tpl.nodes.length === 0) return null;

  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const srcDims = getNodeDefaultDimensions(sourceNode);

  // Identify template root (node with lowest dx, preferring exact type match)
  const firstNode = [...tpl.nodes].sort((a, b) => a.dx - b.dx)[0];
  const reuseRoot = firstNode.type === sourceNode.type && tpl.nodes.length > 1;

  const baseAnchorX = sourceNode.x + srcDims.width + 110;
  const baseAnchorY = sourceNode.y;

  const nodesToCreate = reuseRoot
    ? tpl.nodes.filter((n) => n.key !== firstNode.key)
    : tpl.nodes;

  const minNewDx = Math.min(...nodesToCreate.map((n) => n.dx));
  const minNewDy = Math.min(...nodesToCreate.map((n) => n.dy));
  const maxNewDx = Math.max(...nodesToCreate.map((n) => n.dx)) + 260;
  const maxNewDy = Math.max(...nodesToCreate.map((n) => n.dy)) + 160;
  const blockW = Math.max(260, maxNewDx - minNewDx);
  const blockH = Math.max(160, maxNewDy - minNewDy);

  // Find a non-overlapping vertical slot near sourceNode
  let originX = baseAnchorX - minNewDx;
  let originY = baseAnchorY - (reuseRoot ? firstNode.dy : minNewDy);

  const collidesAt = (ox: number, oy: number) => {
    const left = ox + minNewDx - 24;
    const top = oy + minNewDy - 20;
    const right = left + blockW + 48;
    const bottom = top + blockH + 40;
    return existingNodes.some((n) => {
      if (n.id === sourceNode.id) return false;
      const d = getNodeDefaultDimensions(n);
      const nl = n.x;
      const nt = n.y;
      const nr = nl + d.width;
      const nb = nt + d.height;
      return left < nr && right > nl && top < nb && bottom > nt;
    });
  };

  for (let step = 0; step < 8; step += 1) {
    if (!collidesAt(originX, originY)) break;
    originY += Math.round(blockH * 0.72 + 48);
  }

  const idByKey = new Map<string, string>();
  const typeByKey = new Map<string, NodeTypeId>();

  if (reuseRoot) {
    idByKey.set(firstNode.key, sourceNode.id);
    typeByKey.set(firstNode.key, sourceNode.type);
  }

  const nodes: FunnelNode[] = nodesToCreate.map((tn, idx) => {
    const id = `n-blk-${suffix}-${idx}`;
    idByKey.set(tn.key, id);
    typeByKey.set(tn.key, tn.type);
    const cat = catalogMap.get(tn.type);
    return {
      id,
      type: tn.type,
      category: cat?.category ?? 'action',
      label: tn.label,
      subtitle: tn.subtitle ?? cat?.shortDesc,
      x: Math.round(originX + tn.dx),
      y: Math.round(originY + tn.dy),
      metrics: {
        visitors: 0,
        conversions: 0,
        conversionRate: tn.defaultConversionRate ?? cat?.defaultConversionRate ?? 50,
        cost: 0,
        revenue: 0,
      },
      slaConfig: tn.slaConfig ? { ...tn.slaConfig } : undefined,
      offerState: tn.offerState ? { ...tn.offerState } : undefined,
    };
  });

  const edges: FunnelEdge[] = tpl.edges
    .map((te, idx) => {
      const source = idByKey.get(te.from);
      const target = idByKey.get(te.to);
      const srcType = typeByKey.get(te.from);
      const dstType = typeByKey.get(te.to);
      if (!source || !target || !srcType || !dstType) return null;
      return {
        id: `e-blk-${suffix}-${idx}`,
        source,
        target,
        label: te.label,
        conversionRate: te.conversionRate,
        volume: 0,
        edgeKind: inferEdgeKind(srcType, dstType),
      } as FunnelEdge;
    })
    .filter((e): e is FunnelEdge => Boolean(e));

  // If root was NOT reused, connect sourceNode -> firstNode
  if (!reuseRoot) {
    const rootTargetId = idByKey.get(firstNode.key);
    if (rootTargetId) {
      const rate = sourceNode.metrics.conversionRate || 100;
      edges.unshift({
        id: `e-blk-${suffix}-entry`,
        source: sourceNode.id,
        target: rootTargetId,
        label: `${rate}%`,
        conversionRate: rate,
        volume: Math.round((sourceNode.metrics.visitors * rate) / 100),
        edgeKind: inferEdgeKind(sourceNode.type, firstNode.type),
      });
    }
  }

  return { nodes, edges };
}
