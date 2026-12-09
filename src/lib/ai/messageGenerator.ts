import crypto from 'node:crypto';

export type MessageStyle =
  | 'oferta_relampago'
  | 'achadinho'
  | 'preco_imperdivel'
  | 'promocao_especial'
  | 'oportunidade_economia'
  | 'custo_beneficio'
  | 'oferta_selecionada';

export const MESSAGE_STYLES: { id: MessageStyle; label: string; description: string }[] = [
  {
    id: 'oferta_relampago',
    label: 'Oferta relâmpago',
    description: 'Tom direto e energético destacando queda real de preço.',
  },
  {
    id: 'achadinho',
    label: 'Achadinho do dia',
    description: 'Tom próximo e natural, ideal para grupos de WhatsApp e Telegram.',
  },
  {
    id: 'preco_imperdivel',
    label: 'Preço imperdível',
    description: 'Foco total no valor promocional e na economia real.',
  },
  {
    id: 'promocao_especial',
    label: 'Promoção especial',
    description: 'Apresentação elegante para produtos de destaque.',
  },
  {
    id: 'oportunidade_economia',
    label: 'Oportunidade de economia',
    description: 'Mostra exatamente quanto o comprador economiza em reais.',
  },
  {
    id: 'custo_beneficio',
    label: 'Excelente custo-benefício',
    description: 'Destaca utilidade prática e preço competitivo sem exageros.',
  },
  {
    id: 'oferta_selecionada',
    label: 'Oferta selecionada',
    description: 'Tom de curadoria confiável e objetiva.',
  },
];

export interface ProductCopyInput {
  title: string;
  platformName?: string | null;
  categoryName?: string | null;
  originalPrice?: number | null;
  promoPrice: number;
  discountPercent?: number | null;
  rating?: number | null;
  affiliateUrl: string;
}

export interface GeneratedMessageVariation {
  text: string;
  hash: string;
  style: MessageStyle;
  isUnique: boolean;
}

export interface GenerationResponse {
  providerUsed: 'gemini' | 'openai' | 'engine_local';
  variations: GeneratedMessageVariation[];
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function computeMessageHash(text: string): string {
  const normalized = text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function pickProductEmoji(title: string, category?: string | null): string {
  const haystack = `${title} ${category || ''}`.toLowerCase();
  if (/fone|headset|earbud|airpod|caixa de som|jbl|audio/.test(haystack)) return '🎧';
  if (/celular|smartphone|iphone|samsung|xiaomi|motorola|redmi/.test(haystack)) return '📱';
  if (/notebook|laptop|monitor|ssd|teclado|mouse|pc|inform/.test(haystack)) return '💻';
  if (/gamer|console|playstation|xbox|nintendo|controle/.test(haystack)) return '🎮';
  if (/air fryer|cafeteira|liquidificador|geladeira|micro-ondas|eletro/.test(haystack)) return '🍳';
  if (/casa|decora|organiza|cama|mesa|banho/.test(haystack)) return '🏠';
  if (/perfume|colonia|parfum|beleza|skincare/.test(haystack)) return '✨';
  if (/tenis|cal[cç]ado|bota|sandalia/.test(haystack)) return '👟';
  if (/camiseta|jaqueta|vestido|moda|roupa|bolsa/.test(haystack)) return '👕';
  if (/esporte|academia|bicicleta|fitness|whey/.test(haystack)) return '🏋️';
  if (/carro|automotivo|pneu|moto/.test(haystack)) return '🚗';
  if (/brinquedo|lego|infantil/.test(haystack)) return '🧩';
  if (/relogio|smartwatch|acessorio/.test(haystack)) return '⌚';
  return '🛍️';
}

const STYLE_OPENINGS: Record<MessageStyle, string[]> = {
  oferta_relampago: [
    '⚡ OFERTA RELÂMPAGO NO AR!',
    '🔥 CAIU O PREÇO AGORA!',
    '⚡ ALERTA DE OFERTA RELÂMPAGO!',
    '🚨 PREÇO ATUALIZADO EM OFERTA!',
    '🔥 OPORTUNIDADE RÁPIDA ENCONTRADA!',
  ],
  achadinho: [
    '😍 OLHA ESSE ACHADINHO DE HOJE!',
    '👀 ACHADO INCRÍVEL QUE SEPARAMOS!',
    '🎯 ACHADINHO QUE VALE CONFERIR!',
    '✨ OLHA O QUE ACABAMOS DE ENCONTRAR!',
    '🤩 ACHADO DO DIA NO RADAR!',
  ],
  preco_imperdivel: [
    '💥 PREÇO IMPERDÍVEL!',
    '🏷️ PREÇO DIFÍCIL DE VER ASSIM!',
    '🔥 OFERTA COM PREÇO MUITO BOM!',
    '💰 VALOR QUE CHAMA ATENÇÃO!',
    '📉 PREÇO BAIXOU DE VERDADE!',
  ],
  promocao_especial: [
    '🌟 PROMOÇÃO ESPECIAL DO DIA!',
    '🎁 DESTAQUE PROMOCIONAL!',
    '✨ PROMOÇÃO SELECIONADA PARA VOCÊ!',
    '🔥 ESPECIAL EM PROMOÇÃO HOJE!',
    '🏆 PRODUTO EM PROMOÇÃO ESPECIAL!',
  ],
  oportunidade_economia: [
    '💸 HORA DE ECONOMIZAR DE VERDADE!',
    '🤑 ECONOMIA GARANTIDA NESSA OFERTA!',
    '💰 OPORTUNIDADE DE PAGAR MENOS!',
    '📉 BOA CHANCE DE ECONOMIZAR HOJE!',
    '🏷️ DESCONTO REAL PARA O SEU BOLSO!',
  ],
  custo_beneficio: [
    '✅ EXCELENTE CUSTO-BENEFÍCIO!',
    '👏 QUALIDADE COM PREÇO JUSTO!',
    '💡 OPÇÃO INTELIGENTE PELO VALOR!',
    '⭐ ÓTIMO CUSTO-BENEFÍCIO ENCONTRADO!',
    '🎯 VALE MUITO A PENA PELO PREÇO!',
  ],
  oferta_selecionada: [
    '📌 OFERTA SELECIONADA PELA CURADORIA!',
    '🔎 SEPARADO A DEDO PARA O GRUPO!',
    '✅ OFERTA CONFERIDA E PUBLICADA!',
    '📋 DESTAQUE DA NOSSA SELEÇÃO DE HOJE!',
    '🎯 INDICAÇÃO DO DIA NO PROMOBOT!',
  ],
};

const HOOKS: string[] = [
  'Se você estava esperando um bom momento para comprar, vale olhar essa condição:',
  'Olha só essa opção que apareceu com valor bem atrativo:',
  'Passando para compartilhar essa oferta conferida agora há pouco:',
  'Ótima pedida para quem quer praticidade sem pagar caro:',
  'Conferimos o preço atual e realmente está valendo a pena:',
  'Mais uma oferta filtrada para facilitar sua compra hoje:',
];

const CTAS: string[] = [
  '🛒 COMPRE AQUI:',
  '👉 GARANTA PELO LINK OFICIAL:',
  '🔗 CONFIRA A OFERTA AQUI:',
  '✅ ACESSE DIRETO NO LINK:',
  '🛍️ VER OFERTA NA LOJA:',
  '📲 CLIQUE PARA CONFERIR:',
];

const CLOSERS: string[] = [
  'Os preços podem mudar a qualquer momento conforme a loja.',
  'Confira o valor final direto na página oficial antes de finalizar.',
  'Aproveite enquanto a condição promocional estiver ativa na loja.',
  'Compartilhe com quem também está procurando esse produto!',
  'Salve o link para não perder essa oferta.',
];

function buildPriceLines(input: ProductCopyInput, variantIndex: number): string {
  const promoStr = formatBRL(input.promoPrice);
  const hasRealOriginal =
    typeof input.originalPrice === 'number' && input.originalPrice > input.promoPrice;

  if (hasRealOriginal) {
    const origStr = formatBRL(input.originalPrice!);
    const savings = formatBRL(input.originalPrice! - input.promoPrice);
    const pct =
      input.discountPercent && input.discountPercent > 0
        ? Math.round(input.discountPercent)
        : Math.round(((input.originalPrice! - input.promoPrice) / input.originalPrice!) * 100);

    const templates = [
      `💰 De ${origStr} por apenas ${promoStr}${pct > 0 ? ` (${pct}% OFF)` : ''}!`,
      `📉 Baixou de ${origStr} para ${promoStr} — economia de ${savings}!`,
      `🏷️ Saindo por ${promoStr} (antes ${origStr}${pct > 0 ? ` • -${pct}%` : ''}).`,
      `💸 Antes: ${origStr}\n✅ Agora: ${promoStr} (você economiza ${savings})`,
      `🔥 Valor promocional: ${promoStr} — era ${origStr}${pct > 0 ? ` (${pct}% de desconto)` : ''}!`,
    ];
    return templates[variantIndex % templates.length];
  }

  // Sem preco original real: NUNCA inventa preco riscado ou desconto!
  const noOrigTemplates = [
    `💰 Por apenas ${promoStr}!`,
    `🏷️ Saindo por ${promoStr} na loja oficial.`,
    `✅ Preço atual: ${promoStr}.`,
    `💸 Disponível hoje por ${promoStr}.`,
    `🔥 Valor encontrado: ${promoStr}!`,
  ];
  return noOrigTemplates[variantIndex % noOrigTemplates.length];
}

function generateLocalVariations(
  input: ProductCopyInput,
  style: MessageStyle,
  count: number,
  existingHashes: Set<string>
): GeneratedMessageVariation[] {
  const openings = STYLE_OPENINGS[style] || STYLE_OPENINGS.achadinho;
  const emoji = pickProductEmoji(input.title, input.categoryName);
  const results: GeneratedMessageVariation[] = [];
  const usedInBatch = new Set<string>(existingHashes);

  const seed = crypto.randomInt(0, 1000);
  let attempts = 0;

  while (results.length < count && attempts < count * 8) {
    const idx = seed + attempts;
    attempts += 1;

    const opening = openings[idx % openings.length];
    const hook = HOOKS[(idx + results.length * 2) % HOOKS.length];
    const priceLine = buildPriceLines(input, idx + results.length);
    const cta = CTAS[(idx + results.length) % CTAS.length];
    const closer = CLOSERS[(idx + results.length * 3) % CLOSERS.length];

    const ratingLine =
      typeof input.rating === 'number' && input.rating > 0
        ? `⭐ Avaliação registrada na loja: ${input.rating.toFixed(1)}/5`
        : null;
    const storeLine = input.platformName ? `🏬 Loja: ${input.platformName}` : null;

    const layoutType = (idx + results.length) % 4;
    let lines: string[];

    if (layoutType === 0) {
      lines = [
        opening,
        '',
        hook,
        '',
        `${emoji} ${input.title}`,
        ...(storeLine ? [storeLine] : []),
        ...(ratingLine ? [ratingLine] : []),
        '',
        priceLine,
        '',
        `${cta}\n${input.affiliateUrl}`,
      ];
    } else if (layoutType === 1) {
      lines = [
        opening,
        '',
        `${emoji} ${input.title}`,
        priceLine,
        ...(ratingLine ? [ratingLine] : []),
        '',
        closer,
        '',
        `${cta}\n${input.affiliateUrl}`,
      ];
    } else if (layoutType === 2) {
      lines = [
        `${opening}`,
        `${emoji} ${input.title}`,
        ...(storeLine ? [storeLine] : []),
        '',
        priceLine,
        '',
        hook,
        '',
        `${cta}\n${input.affiliateUrl}`,
      ];
    } else {
      lines = [
        opening,
        '',
        `${emoji} ${input.title}`,
        '',
        priceLine,
        ...(storeLine ? [storeLine] : []),
        ...(ratingLine ? [ratingLine] : []),
        '',
        `${cta}\n${input.affiliateUrl}`,
        '',
        `ℹ️ ${closer}`,
      ];
    }

    const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    const hash = computeMessageHash(text);

    if (!usedInBatch.has(hash)) {
      usedInBatch.add(hash);
      results.push({ text, hash, style, isUnique: true });
    }
  }

  return results;
}

function buildAiPrompt(
  input: ProductCopyInput,
  style: MessageStyle,
  count: number
): string {
  const styleLabel = MESSAGE_STYLES.find((s) => s.id === style)?.label || style;
  const hasOrig =
    typeof input.originalPrice === 'number' && input.originalPrice > input.promoPrice;

  return `Você é um redator brasileiro especialista em grupos de ofertas no WhatsApp e Telegram.
Gere exatamente ${count} variações COMPLETAMENTE DIFERENTES entre si para divulgar o produto abaixo no estilo "${styleLabel}".

DADOS REAIS DO PRODUTO (use APENAS estes dados):
- Nome: ${input.title}
- Plataforma/Loja: ${input.platformName || 'Não informada'}
- Categoria: ${input.categoryName || 'Não informada'}
- Preço promocional real: ${formatBRL(input.promoPrice)}
- Preço original real: ${hasOrig ? formatBRL(input.originalPrice!) : 'Não informado (NÃO invente preço anterior nem percentual de desconto!)'}
- Avaliação real: ${typeof input.rating === 'number' ? `${input.rating}/5` : 'Não informada (NÃO invente avaliações!)'}
- Link de afiliado obrigatório: ${input.affiliateUrl}

REGRAS OBRIGATÓRIAS:
1. Português brasileiro natural, persuasivo e limpo.
2. Varie títulos, emojis, estrutura, chamadas e encerramentos entre as ${count} variações.
3. NUNCA invente descontos, preços, avaliações, características técnicas ou urgência falsa de estoque acabando.
4. Inclua exatamente o link ${input.affiliateUrl} em TODAS as variações.
5. Responda APENAS com um JSON válido no formato: {"variations": ["mensagem 1", "mensagem 2"]}`;
}

async function tryGeminiGeneration(
  input: ProductCopyInput,
  style: MessageStyle,
  count: number
): Promise<string[] | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const prompt = buildAiPrompt(input, style, count);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.9,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(15_000),
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    const rawText: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed?.variations)) return null;
    return parsed.variations.filter((v: unknown): v is string => typeof v === 'string');
  } catch {
    return null;
  }
}

async function tryOpenAiGeneration(
  input: ProductCopyInput,
  style: MessageStyle,
  count: number
): Promise<string[] | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const prompt = buildAiPrompt(input, style, count);
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.9,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const rawText: string | undefined = data?.choices?.[0]?.message?.content;
    if (!rawText) return null;

    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed?.variations)) return null;
    return parsed.variations.filter((v: unknown): v is string => typeof v === 'string');
  } catch {
    return null;
  }
}

/**
 * Gera variacoes promocionais unicas usando IA externa (Gemini/OpenAI) quando configurada,
 * com fallback automatico para o Motor Criativo Local anti-repeticao.
 */
export async function generatePromotionalMessages(params: {
  product: ProductCopyInput;
  style: MessageStyle;
  variationsCount: number;
  existingHashes?: Set<string>;
}): Promise<GenerationResponse> {
  const count = Math.max(1, Math.min(params.variationsCount, 5));
  const existing = params.existingHashes ?? new Set<string>();
  const preferredProvider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();

  let aiTexts: string[] | null = null;
  let providerUsed: GenerationResponse['providerUsed'] = 'engine_local';

  if (preferredProvider === 'openai') {
    aiTexts = await tryOpenAiGeneration(params.product, params.style, count);
    if (aiTexts) providerUsed = 'openai';
  } else {
    aiTexts = await tryGeminiGeneration(params.product, params.style, count);
    if (aiTexts) providerUsed = 'gemini';
  }

  if (!aiTexts && preferredProvider !== 'openai') {
    aiTexts = await tryOpenAiGeneration(params.product, params.style, count);
    if (aiTexts) providerUsed = 'openai';
  }

  if (aiTexts && aiTexts.length > 0) {
    const validated: GeneratedMessageVariation[] = [];
    const seen = new Set<string>(existing);

    for (const raw of aiTexts) {
      let text = raw.trim();
      if (!text.includes(params.product.affiliateUrl)) {
        text = `${text}\n\n🛒 Confira aqui:\n${params.product.affiliateUrl}`;
      }
      const hash = computeMessageHash(text);
      if (!seen.has(hash)) {
        seen.add(hash);
        validated.push({ text, hash, style: params.style, isUnique: true });
      }
    }

    if (validated.length >= count) {
      return { providerUsed, variations: validated.slice(0, count) };
    }

    // Completa eventual falta sem repetir
    const extra = generateLocalVariations(
      params.product,
      params.style,
      count - validated.length,
      seen
    );
    return { providerUsed, variations: [...validated, ...extra] };
  }

  return {
    providerUsed: 'engine_local',
    variations: generateLocalVariations(params.product, params.style, count, existing),
  };
}
