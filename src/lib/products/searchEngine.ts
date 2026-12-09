import crypto from 'node:crypto';
import type { SupportedPlatformSlug } from '@/lib/links/generator';

export interface SearchFilters {
  categorySlugs: string[];
  categoryNames: string[];
  keyword?: string;
  minPrice?: number | null;
  maxPrice?: number | null;
  minDiscount: number;
  minRating?: number | null;
  onlyInStock: boolean;
  preferBestsellers: boolean;
  limit: number;
}

export interface DiscoveredProduct {
  platformSlug: SupportedPlatformSlug;
  platformId: number;
  categorySlug: string | null;
  externalId: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  originalUrl: string;
  originalPrice: number | null;
  promoPrice: number;
  discountPercent: number;
  rating: number | null;
  reviewCount: number | null;
  salesCount: number | null;
  inStock: boolean | null;
  rawMetadata: Record<string, unknown>;
}

export interface PlatformSearchReport {
  platformSlug: SupportedPlatformSlug;
  platformName: string;
  accountLabel: string;
  status: 'ok' | 'limited' | 'error';
  foundCount: number;
  message: string;
}

const CATEGORY_KEYWORDS: Record<string, string> = {
  eletronicos: 'eletronicos oferta',
  celulares: 'smartphone celular',
  informatica: 'notebook monitor ssd',
  'perifericos-gamer': 'headset mouse teclado gamer',
  'casa-e-decoracao': 'casa decoracao organizacao',
  eletrodomesticos: 'air fryer cafeteira eletrodomestico',
  'moda-masculina': 'camiseta jaqueta moda masculina',
  'moda-feminina': 'vestido bolsa moda feminina',
  calcados: 'tenis calcado promocao',
  esportes: 'bicicleta halteres esporte fitness',
  beleza: 'skincare maquiagem beleza',
  perfumes: 'perfume importado eau de parfum',
  brinquedos: 'lego brinquedo infantil',
  'produtos-automotivos': 'acessorio automotivo carro',
  acessorios: 'relogio smartwatch fone bluetooth',
  'ofertas-variadas': 'oferta relampago promocao',
};

function buildQueryTerm(filters: SearchFilters): string {
  if (filters.keyword?.trim()) {
    return filters.keyword.trim();
  }
  const firstSlug = filters.categorySlugs[0];
  if (firstSlug && CATEGORY_KEYWORDS[firstSlug]) {
    return CATEGORY_KEYWORDS[firstSlug];
  }
  if (filters.categoryNames[0]) {
    return filters.categoryNames[0];
  }
  return 'oferta promocao';
}

function calcDiscount(originalPrice: number | null, promoPrice: number): number {
  if (!originalPrice || originalPrice <= promoPrice || promoPrice <= 0) return 0;
  return Number((((originalPrice - promoPrice) / originalPrice) * 100).toFixed(2));
}

/**
 * Filtra e ordena produtos reais retornados pelas APIs oficiais conforme preferencias do usuario.
 */
export function filterAndRankProducts(
  items: DiscoveredProduct[],
  filters: SearchFilters
): DiscoveredProduct[] {
  const filtered = items.filter((item) => {
    if (!item.promoPrice || item.promoPrice <= 0) return false;
    if (filters.minPrice != null && item.promoPrice < filters.minPrice) return false;
    if (filters.maxPrice != null && item.promoPrice > filters.maxPrice) return false;
    if (filters.minDiscount > 0 && item.discountPercent < filters.minDiscount) return false;
    if (filters.onlyInStock && item.inStock === false) return false;
    if (
      filters.minRating != null &&
      item.rating != null &&
      item.rating < filters.minRating
    ) {
      return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (filters.preferBestsellers) {
      const salesDiff = (b.salesCount ?? 0) - (a.salesCount ?? 0);
      if (salesDiff !== 0) return salesDiff;
    }
    return b.discountPercent - a.discountPercent;
  });

  return filtered.slice(0, Math.max(1, Math.min(filters.limit, 50)));
}

/**
 * Executa busca real na API oficial da plataforma vinculada a conta do usuario.
 * Nunca fabrica produtos ficticios quando uma API nao suporta busca ou rejeita credenciais.
 */
export async function searchPlatformProducts(params: {
  platformId: number;
  platformSlug: SupportedPlatformSlug;
  platformName: string;
  accountLabel: string;
  affiliateId: string;
  credentials: Record<string, string>;
  filters: SearchFilters;
}): Promise<{ products: DiscoveredProduct[]; report: PlatformSearchReport }> {
  const queryTerm = buildQueryTerm(params.filters);
  const categorySlug = params.filters.categorySlugs[0] ?? null;

  try {
    switch (params.platformSlug) {
      case 'mercadolivre': {
        const searchUrl = new URL('https://api.mercadolibre.com/sites/MLB/search');
        searchUrl.searchParams.set('q', queryTerm);
        searchUrl.searchParams.set('limit', String(Math.min(params.filters.limit * 2, 50)));
        if (params.filters.preferBestsellers) {
          searchUrl.searchParams.set('sort', 'relevance');
        }

        const headers: Record<string, string> = { Accept: 'application/json' };
        if (params.credentials.access_token?.trim()) {
          headers.Authorization = `Bearer ${params.credentials.access_token.trim()}`;
        }

        const res = await fetch(searchUrl.toString(), {
          headers,
          signal: AbortSignal.timeout(10_000),
        });

        const data = await res.json().catch(() => null);
        if (!res.ok || !Array.isArray(data?.results)) {
          return {
            products: [],
            report: {
              platformSlug: 'mercadolivre',
              platformName: params.platformName,
              accountLabel: params.accountLabel,
              status: 'error',
              foundCount: 0,
              message:
                res.status === 403 || res.status === 401
                  ? 'API do Mercado Livre exigiu autenticação OAuth 2.0 (autorize em Minhas Contas).'
                  : `API do Mercado Livre retornou HTTP ${res.status}.`,
            },
          };
        }

        const mapped: DiscoveredProduct[] = data.results.map(
          (item: Record<string, unknown>) => {
            const promoPrice = Number(item.price ?? 0);
            const originalPrice =
              typeof item.original_price === 'number' && item.original_price > promoPrice
                ? item.original_price
                : null;
            const availableQty =
              typeof item.available_quantity === 'number' ? item.available_quantity : null;
            const soldQty =
              typeof item.sold_quantity === 'number' ? item.sold_quantity : null;

            return {
              platformSlug: 'mercadolivre',
              platformId: params.platformId,
              categorySlug,
              externalId: String(item.id || ''),
              title: String(item.title || 'Produto Mercado Livre'),
              description: null,
              imageUrl:
                typeof item.thumbnail === 'string'
                  ? item.thumbnail.replace(/^http:\/\//i, 'https://')
                  : null,
              originalUrl: String(item.permalink || ''),
              originalPrice,
              promoPrice,
              discountPercent: calcDiscount(originalPrice, promoPrice),
              rating: null,
              reviewCount: null,
              salesCount: soldQty,
              inStock: availableQty !== null ? availableQty > 0 : null,
              rawMetadata: { condition: item.condition, currency: item.currency_id },
            };
          }
        );

        const filtered = filterAndRankProducts(mapped, params.filters);
        return {
          products: filtered,
          report: {
            platformSlug: 'mercadolivre',
            platformName: params.platformName,
            accountLabel: params.accountLabel,
            status: 'ok',
            foundCount: filtered.length,
            message: `${filtered.length} oferta(s) compatível(is) encontrada(s) na API do Mercado Livre.`,
          },
        };
      }

      case 'shopee': {
        const appId = params.credentials.app_id?.trim();
        const secret = params.credentials.app_secret?.trim();
        if (!appId || !secret) {
          return {
            products: [],
            report: {
              platformSlug: 'shopee',
              platformName: params.platformName,
              accountLabel: params.accountLabel,
              status: 'error',
              foundCount: 0,
              message: 'AppId e Secret Key da Shopee Open API são necessários para busca automática.',
            },
          };
        }

        const timestamp = Math.floor(Date.now() / 1000);
        const gql = {
          query: `query SearchOffers($keyword: String, $limit: Int, $sortType: Int) {
            productOfferV2(keyword: $keyword, limit: $limit, sortType: $sortType) {
              nodes {
                itemId
                productName
                imageUrl
                productLink
                priceMin
                priceMax
                priceDiscountRate
                ratingStar
                sales
              }
            }
          }`,
          variables: {
            keyword: queryTerm,
            limit: Math.min(params.filters.limit * 2, 50),
            sortType: params.filters.preferBestsellers ? 2 : 1,
          },
        };
        const payload = JSON.stringify(gql);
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
        const nodes = data?.data?.productOfferV2?.nodes;
        if (!res.ok || !Array.isArray(nodes)) {
          return {
            products: [],
            report: {
              platformSlug: 'shopee',
              platformName: params.platformName,
              accountLabel: params.accountLabel,
              status: 'error',
              foundCount: 0,
              message: data?.errors?.[0]?.message || `Shopee Open API retornou HTTP ${res.status}.`,
            },
          };
        }

        const mapped: DiscoveredProduct[] = nodes.map((n: Record<string, unknown>) => {
          const promoPrice = Number(n.priceMin ?? 0);
          const discount = Number(n.priceDiscountRate ?? 0);
          const originalPrice =
            discount > 0 && discount < 100
              ? Number((promoPrice / (1 - discount / 100)).toFixed(2))
              : null;

          return {
            platformSlug: 'shopee',
            platformId: params.platformId,
            categorySlug,
            externalId: String(n.itemId || ''),
            title: String(n.productName || 'Produto Shopee'),
            description: null,
            imageUrl: typeof n.imageUrl === 'string' ? n.imageUrl : null,
            originalUrl: String(n.productLink || ''),
            originalPrice,
            promoPrice,
            discountPercent: discount,
            rating: n.ratingStar ? Number(n.ratingStar) : null,
            reviewCount: null,
            salesCount: n.sales ? Number(n.sales) : null,
            inStock: true,
            rawMetadata: {},
          };
        });

        const filtered = filterAndRankProducts(mapped, params.filters);
        return {
          products: filtered,
          report: {
            platformSlug: 'shopee',
            platformName: params.platformName,
            accountLabel: params.accountLabel,
            status: 'ok',
            foundCount: filtered.length,
            message: `${filtered.length} oferta(s) encontrada(s) na Shopee Open API.`,
          },
        };
      }

      case 'aliexpress': {
        const appKey = params.credentials.app_key?.trim();
        const appSecret = params.credentials.app_secret?.trim();
        if (!appKey || !appSecret) {
          return {
            products: [],
            report: {
              platformSlug: 'aliexpress',
              platformName: params.platformName,
              accountLabel: params.accountLabel,
              status: 'error',
              foundCount: 0,
              message: 'App Key e App Secret da AliExpress Open Platform são obrigatórios.',
            },
          };
        }

        const apiParams: Record<string, string> = {
          app_key: appKey,
          keywords: queryTerm,
          method: 'aliexpress.affiliate.product.query',
          page_size: String(Math.min(params.filters.limit * 2, 50)),
          sign_method: 'sha256',
          sort: params.filters.preferBestsellers ? 'LAST_VOLUME_DESC' : 'SALE_PRICE_ASC',
          target_currency: 'BRL',
          target_language: 'PT',
          timestamp: String(Date.now()),
          tracking_id: params.affiliateId,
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

        const res = await fetch(
          `https://api-sg.aliexpress.com/sync?${new URLSearchParams({ ...apiParams, sign }).toString()}`,
          { method: 'POST', signal: AbortSignal.timeout(10_000) }
        );

        const data = await res.json().catch(() => null);
        const list =
          data?.aliexpress_affiliate_product_query_response?.resp_result?.result?.products
            ?.product;

        if (!res.ok || !Array.isArray(list)) {
          return {
            products: [],
            report: {
              platformSlug: 'aliexpress',
              platformName: params.platformName,
              accountLabel: params.accountLabel,
              status: 'error',
              foundCount: 0,
              message:
                data?.error_response?.msg || `AliExpress API retornou HTTP ${res.status}.`,
            },
          };
        }

        const mapped: DiscoveredProduct[] = list.map((p: Record<string, unknown>) => {
          const promoPrice = Number(p.target_sale_price ?? 0);
          const originalPrice = p.target_original_price
            ? Number(p.target_original_price)
            : null;
          return {
            platformSlug: 'aliexpress',
            platformId: params.platformId,
            categorySlug,
            externalId: String(p.product_id || ''),
            title: String(p.product_title || 'Produto AliExpress'),
            description: null,
            imageUrl: typeof p.product_main_image_url === 'string' ? p.product_main_image_url : null,
            originalUrl: String(p.product_detail_url || ''),
            originalPrice,
            promoPrice,
            discountPercent: calcDiscount(originalPrice, promoPrice),
            rating: p.evaluate_rate
              ? Number((parseFloat(String(p.evaluate_rate)) / 20).toFixed(2))
              : null,
            reviewCount: null,
            salesCount: p.lastest_volume ? Number(p.lastest_volume) : null,
            inStock: true,
            rawMetadata: {},
          };
        });

        const filtered = filterAndRankProducts(mapped, params.filters);
        return {
          products: filtered,
          report: {
            platformSlug: 'aliexpress',
            platformName: params.platformName,
            accountLabel: params.accountLabel,
            status: 'ok',
            foundCount: filtered.length,
            message: `${filtered.length} oferta(s) encontrada(s) na AliExpress Open Platform.`,
          },
        };
      }

      case 'amazon': {
        return {
          products: [],
          report: {
            platformSlug: 'amazon',
            platformName: params.platformName,
            accountLabel: params.accountLabel,
            status: 'limited',
            foundCount: 0,
            message:
              'Busca automática na Amazon exige credenciais PA-API 5.0 / Creators API ativas com cota aprovada. Você pode cadastrar ofertas Amazon manualmente abaixo e o PromoBot converte o link com sua Partner Tag automaticamente.',
          },
        };
      }

      case 'magalu':
      case 'kabum': {
        return {
          products: [],
          report: {
            platformSlug: params.platformSlug,
            platformName: params.platformName,
            accountLabel: params.accountLabel,
            status: 'limited',
            foundCount: 0,
            message: `${params.platformName} não disponibiliza API pública de busca automática. Use o cadastro rápido de oferta (curadoria semiautomática) abaixo para incluir produtos e gerar links.`,
          },
        };
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro de rede ao consultar plataforma.';
    return {
      products: [],
      report: {
        platformSlug: params.platformSlug,
        platformName: params.platformName,
        accountLabel: params.accountLabel,
        status: 'error',
        foundCount: 0,
        message: `Falha ao consultar ${params.platformName}: ${msg}`,
      },
    };
  }
}
