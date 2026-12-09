import crypto from 'node:crypto';

export type SupportedPlatformSlug =
  | 'shopee'
  | 'amazon'
  | 'mercadolivre'
  | 'aliexpress'
  | 'magalu'
  | 'kabum';

export interface LinkGenerationResult {
  ok: boolean;
  platformSlug: SupportedPlatformSlug | null;
  normalizedUrl: string;
  affiliateUrl: string | null;
  method: string;
  errorReason: string | null;
}

const DOMAIN_MAP: { slug: SupportedPlatformSlug; patterns: RegExp[] }[] = [
  {
    slug: 'shopee',
    patterns: [/(^|\.)shopee\.com\.br$/i, /(^|\.)shp\.ee$/i, /(^|\.)s\.shopee\.com\.br$/i],
  },
  {
    slug: 'amazon',
    patterns: [/(^|\.)amazon\.com\.br$/i, /(^|\.)amazon\.com$/i, /(^|\.)amzn\.to$/i],
  },
  {
    slug: 'mercadolivre',
    patterns: [
      /(^|\.)mercadolivre\.com\.br$/i,
      /(^|\.)mercadolibre\.com$/i,
      /(^|\.)meli\.la$/i,
    ],
  },
  {
    slug: 'aliexpress',
    patterns: [/(^|\.)aliexpress\.com$/i, /(^|\.)s\.click\.aliexpress\.com$/i],
  },
  {
    slug: 'magalu',
    patterns: [/(^|\.)magazineluiza\.com\.br$/i, /(^|\.)magazinevoce\.com\.br$/i],
  },
  {
    slug: 'kabum',
    patterns: [/(^|\.)kabum\.com\.br$/i],
  },
];

/**
 * Identifica a plataforma de origem a partir da URL oficial do produto.
 */
export function detectPlatformFromUrl(rawUrl: string): {
  validUrl: boolean;
  parsedUrl: URL | null;
  platformSlug: SupportedPlatformSlug | null;
} {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { validUrl: false, parsedUrl: null, platformSlug: null };
    }

    for (const entry of DOMAIN_MAP) {
      if (entry.patterns.some((re) => re.test(parsed.hostname))) {
        return { validUrl: true, parsedUrl: parsed, platformSlug: entry.slug };
      }
    }

    return { validUrl: true, parsedUrl: parsed, platformSlug: null };
  } catch {
    return { validUrl: false, parsedUrl: null, platformSlug: null };
  }
}

/**
 * Remove parametros de rastreamento de terceiros para preservar a comissao da conta conectada.
 */
export function normalizeProductUrl(parsed: URL): string {
  const clean = new URL(parsed.toString());
  const stripParams = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
    'tag',
    'ref',
    'ref_',
    'aff_id',
    'aff_fcid',
    'aff_fsk',
    'aff_platform',
    'matt_tool',
    'matt_word',
    'sourceId',
    'awinaffid',
  ];
  for (const param of stripParams) {
    clean.searchParams.delete(param);
  }
  return clean.toString();
}

function validateGeneratedUrl(url: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Gera link personalizado de afiliado usando o mecanismo proprio de cada plataforma.
 * Nunca retorna links genericos ou inventados quando a conversao falha.
 */
export async function generateAffiliateLink(params: {
  rawUrl: string;
  platformSlug: SupportedPlatformSlug;
  affiliateId: string;
  credentials: Record<string, string>;
}): Promise<LinkGenerationResult> {
  const detection = detectPlatformFromUrl(params.rawUrl);
  if (!detection.validUrl || !detection.parsedUrl) {
    return {
      ok: false,
      platformSlug: null,
      normalizedUrl: params.rawUrl,
      affiliateUrl: null,
      method: 'validation',
      errorReason: 'URL inválida. Informe um link completo começando com https://',
    };
  }

  if (detection.platformSlug && detection.platformSlug !== params.platformSlug) {
    return {
      ok: false,
      platformSlug: detection.platformSlug,
      normalizedUrl: params.rawUrl,
      affiliateUrl: null,
      method: 'validation',
      errorReason: `A URL informada pertence à plataforma "${detection.platformSlug}", mas a conta selecionada é de "${params.platformSlug}".`,
    };
  }

  const normalizedUrl = normalizeProductUrl(detection.parsedUrl);
  const affiliateId = params.affiliateId.trim();
  const creds = params.credentials;

  try {
    switch (params.platformSlug) {
      case 'shopee': {
        const appId = creds.app_id?.trim();
        const secret = creds.app_secret?.trim();
        if (!appId || !secret) {
          return {
            ok: false,
            platformSlug: 'shopee',
            normalizedUrl,
            affiliateUrl: null,
            method: 'shopee_graphql',
            errorReason:
              'Credenciais da Open API Shopee (AppId e Secret Key) não estão configuradas nesta conta.',
          };
        }

        const timestamp = Math.floor(Date.now() / 1000);
        const mutation = {
          query: `mutation GenerateLink($originUrl: String!, $subIds: [String!]) {
            generateShortLink(input: { originUrl: $originUrl, subIds: $subIds }) {
              shortLink
            }
          }`,
          variables: {
            originUrl: normalizedUrl,
            subIds: ['promobot', affiliateId],
          },
        };
        const payload = JSON.stringify(mutation);
        const signature = crypto
          .createHash('sha256')
          .update(`${appId}${timestamp}${payload}${secret}`)
          .digest('hex');

        const res = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
          },
          body: payload,
          signal: AbortSignal.timeout(10_000),
        });

        const data = await res.json().catch(() => null);
        const shortLink: string | undefined = data?.data?.generateShortLink?.shortLink;

        if (!res.ok || !shortLink || !validateGeneratedUrl(shortLink)) {
          const reason =
            data?.errors?.[0]?.message || `API Shopee retornou HTTP ${res.status} sem shortLink.`;
          return {
            ok: false,
            platformSlug: 'shopee',
            normalizedUrl,
            affiliateUrl: null,
            method: 'shopee_graphql',
            errorReason: `Não foi possível converter via API Shopee: ${reason}`,
          };
        }

        return {
          ok: true,
          platformSlug: 'shopee',
          normalizedUrl,
          affiliateUrl: shortLink,
          method: 'shopee_graphql',
          errorReason: null,
        };
      }

      case 'amazon': {
        const asinMatch =
          detection.parsedUrl.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i) ||
          detection.parsedUrl.pathname.match(/\/([A-Z0-9]{10})(?:[/?]|$)/i);

        if (!asinMatch) {
          return {
            ok: false,
            platformSlug: 'amazon',
            normalizedUrl,
            affiliateUrl: null,
            method: 'amazon_canonical_tag',
            errorReason:
              'Não foi possível identificar o código ASIN de 10 caracteres na URL da Amazon. Use o link direto da página do produto (ex: amazon.com.br/dp/B0...).',
          };
        }

        const asin = asinMatch[1].toUpperCase();
        const marketplace = creds.marketplace?.trim() || 'www.amazon.com.br';
        const affiliateUrl = `https://${marketplace}/dp/${asin}?tag=${encodeURIComponent(
          affiliateId
        )}&linkCode=ogi&th=1&psc=1`;

        return {
          ok: validateGeneratedUrl(affiliateUrl),
          platformSlug: 'amazon',
          normalizedUrl: `https://${marketplace}/dp/${asin}`,
          affiliateUrl,
          method: 'amazon_canonical_tag',
          errorReason: null,
        };
      }

      case 'mercadolivre': {
        const mlUrl = new URL(normalizedUrl);
        mlUrl.searchParams.set('matt_tool', affiliateId);
        mlUrl.searchParams.set('matt_word', 'promobot');
        const affiliateUrl = mlUrl.toString();

        return {
          ok: validateGeneratedUrl(affiliateUrl),
          platformSlug: 'mercadolivre',
          normalizedUrl,
          affiliateUrl,
          method: creds.access_token ? 'mercadolivre_oauth_tag' : 'mercadolivre_tag',
          errorReason: null,
        };
      }

      case 'aliexpress': {
        const appKey = creds.app_key?.trim();
        const appSecret = creds.app_secret?.trim();
        if (!appKey || !appSecret) {
          return {
            ok: false,
            platformSlug: 'aliexpress',
            normalizedUrl,
            affiliateUrl: null,
            method: 'aliexpress_open_api',
            errorReason:
              'App Key e App Secret da AliExpress Open Platform não estão configurados nesta conta.',
          };
        }

        const apiParams: Record<string, string> = {
          app_key: appKey,
          method: 'aliexpress.affiliate.link.generate',
          promotion_link_type: '0',
          sign_method: 'sha256',
          source_values: normalizedUrl,
          timestamp: String(Date.now()),
          tracking_id: affiliateId,
        };

        const sortedBase = Object.keys(apiParams)
          .sort()
          .map((k) => `${k}${apiParams[k]}`)
          .join('');
        const sign = crypto
          .createHmac('sha256', appSecret)
          .update(sortedBase)
          .digest('hex')
          .toUpperCase();

        const queryStr = new URLSearchParams({ ...apiParams, sign }).toString();
        const res = await fetch(`https://api-sg.aliexpress.com/sync?${queryStr}`, {
          method: 'POST',
          signal: AbortSignal.timeout(10_000),
        });

        const data = await res.json().catch(() => null);
        const promoLink: string | undefined =
          data?.aliexpress_affiliate_link_generate_response?.resp_result?.result?.promotion_links
            ?.promotion_link?.[0]?.promotion_link;

        if (!res.ok || !promoLink || !validateGeneratedUrl(promoLink)) {
          const reason =
            data?.error_response?.msg ||
            data?.aliexpress_affiliate_link_generate_response?.resp_result?.resp_msg ||
            `API AliExpress retornou HTTP ${res.status}.`;
          return {
            ok: false,
            platformSlug: 'aliexpress',
            normalizedUrl,
            affiliateUrl: null,
            method: 'aliexpress_open_api',
            errorReason: `Não foi possível converter via API AliExpress: ${reason}`,
          };
        }

        return {
          ok: true,
          platformSlug: 'aliexpress',
          normalizedUrl,
          affiliateUrl: promoLink,
          method: 'aliexpress_open_api',
          errorReason: null,
        };
      }

      case 'magalu': {
        const storeSlug = (creds.store_slug || affiliateId).trim().toLowerCase();
        if (!/^[a-z0-9-]+$/.test(storeSlug)) {
          return {
            ok: false,
            platformSlug: 'magalu',
            normalizedUrl,
            affiliateUrl: null,
            method: 'magalu_parceiro_store',
            errorReason: 'Slug da loja Parceiro Magalu inválido nesta conta.',
          };
        }

        let productPath = detection.parsedUrl.pathname;
        // Se a URL ja vier de outra loja magazinevoce.com.br/<outra-loja>/..., remove o primeiro segmento
        if (detection.parsedUrl.hostname.toLowerCase().includes('magazinevoce.com.br')) {
          const segments = productPath.split('/').filter(Boolean);
          if (segments.length >= 2) {
            productPath = '/' + segments.slice(1).join('/');
          }
        }

        if (!productPath || productPath === '/') {
          return {
            ok: false,
            platformSlug: 'magalu',
            normalizedUrl,
            affiliateUrl: null,
            method: 'magalu_parceiro_store',
            errorReason: 'Informe a URL de um produto específico da Magalu, não apenas a página inicial.',
          };
        }

        const affiliateUrl = `https://www.magazinevoce.com.br/${storeSlug}${productPath}`;
        return {
          ok: validateGeneratedUrl(affiliateUrl),
          platformSlug: 'magalu',
          normalizedUrl,
          affiliateUrl,
          method: 'magalu_parceiro_store',
          errorReason: null,
        };
      }

      case 'kabum': {
        const network = (creds.network || 'awin').toLowerCase();
        let affiliateUrl: string;
        if (network === 'lomadee') {
          affiliateUrl = `https://redir.lomadee.com/v2/deeplink?url=${encodeURIComponent(
            normalizedUrl
          )}&sourceId=${encodeURIComponent(affiliateId)}`;
        } else {
          // Awin Advertiser MID 17729 = KaBuM BR
          affiliateUrl = `https://www.awin1.com/cread.php?awinmid=17729&awinaffid=${encodeURIComponent(
            affiliateId
          )}&ued=${encodeURIComponent(normalizedUrl)}`;
        }

        return {
          ok: validateGeneratedUrl(affiliateUrl),
          platformSlug: 'kabum',
          normalizedUrl,
          affiliateUrl,
          method: `kabum_${network}_deeplink`,
          errorReason: null,
        };
      }

      default:
        return {
          ok: false,
          platformSlug: null,
          normalizedUrl,
          affiliateUrl: null,
          method: 'unsupported',
          errorReason: 'Plataforma ainda não possui conversor de links configurado.',
        };
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Erro inesperado ao gerar link.';
    return {
      ok: false,
      platformSlug: params.platformSlug,
      normalizedUrl,
      affiliateUrl: null,
      method: 'exception',
      errorReason: `Falha na geração do link: ${reason}`,
    };
  }
}
