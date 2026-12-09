import type { ChannelType } from '@/types/database';

export interface DispatchResult {
  ok: boolean;
  status: 'sent' | 'failed' | 'manual_ready';
  message: string;
  shareUrl?: string;
}

/**
 * Verifica se o horario atual (no fuso do usuario) esta dentro da janela configurada.
 */
export function isWithinScheduleWindow(
  startHour: string,
  endHour: string,
  timezone = 'America/Sao_Paulo',
  now = new Date()
): boolean {
  try {
    const formatter = new Intl.DateTimeFormat('pt-BR', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const currentHHMM = formatter.format(now);
    const start = startHour.slice(0, 5);
    const end = endHour.slice(0, 5);

    if (start <= end) {
      return currentHHMM >= start && currentHHMM <= end;
    }
    // Janela que atravessa meia-noite (ex: 22:00 - 06:00)
    return currentHHMM >= start || currentHHMM <= end;
  } catch {
    return true;
  }
}

/**
 * Encaminha uma mensagem promocional pelo mecanismo oficial autorizado do canal.
 * Nunca utiliza automacao nao autorizada ou manipulacao de sessoes do WhatsApp Web.
 */
export async function dispatchToChannel(params: {
  channelType: ChannelType;
  destinationId: string | null;
  config: Record<string, string>;
  messageText: string;
}): Promise<DispatchResult> {
  try {
    switch (params.channelType) {
      case 'telegram': {
        const botToken = params.config.bot_token?.trim();
        const chatId = params.destinationId?.trim();

        if (!botToken || !chatId) {
          return {
            ok: false,
            status: 'failed',
            message: 'Bot Token e Chat ID / @canal são obrigatórios para o Telegram.',
          };
        }

        const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: params.messageText,
            disable_web_page_preview: false,
          }),
          signal: AbortSignal.timeout(10_000),
        });

        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          return {
            ok: false,
            status: 'failed',
            message: `Telegram Bot API recusou o envio: ${data?.description || `HTTP ${res.status}`}`,
          };
        }

        return {
          ok: true,
          status: 'sent',
          message: `Mensagem enviada com sucesso para o Telegram (${chatId}).`,
        };
      }

      case 'whatsapp_business': {
        const accessToken = params.config.access_token?.trim();
        const phoneNumberId = params.config.phone_number_id?.trim();
        const recipientPhone = params.destinationId?.trim();

        if (!accessToken || !phoneNumberId || !recipientPhone) {
          return {
            ok: false,
            status: 'failed',
            message:
              'Access Token, Phone Number ID e número de destino (com DDI, ex: 5511999999999) são obrigatórios para a WhatsApp Business Cloud API.',
          };
        }

        const res = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: recipientPhone.replace(/\D/g, ''),
              type: 'text',
              text: { preview_url: true, body: params.messageText },
            }),
            signal: AbortSignal.timeout(10_000),
          }
        );

        const data = await res.json().catch(() => null);
        if (!res.ok) {
          return {
            ok: false,
            status: 'failed',
            message: `WhatsApp Business API recusou o envio: ${data?.error?.message || `HTTP ${res.status}`}`,
          };
        }

        return {
          ok: true,
          status: 'sent',
          message: 'Mensagem encaminhada via WhatsApp Business Cloud API oficial.',
        };
      }

      case 'whatsapp_manual': {
        const shareUrl = `https://wa.me/?text=${encodeURIComponent(params.messageText)}`;
        return {
          ok: true,
          status: 'manual_ready',
          message:
            'Oferta pronta para compartilhamento autorizado em 1 clique no seu grupo/comunidade de WhatsApp.',
          shareUrl,
        };
      }

      case 'webhook': {
        const webhookUrl = params.destinationId?.trim();
        if (!webhookUrl || !/^https?:\/\//i.test(webhookUrl)) {
          return {
            ok: false,
            status: 'failed',
            message: 'Informe uma URL de Webhook válida (https://...).',
          };
        }

        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (params.config.secret_header?.trim()) {
          headers['X-PromoBot-Secret'] = params.config.secret_header.trim();
        }

        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            source: 'PromoBot',
            message: params.messageText,
            timestamp: new Date().toISOString(),
          }),
          signal: AbortSignal.timeout(10_000),
        });

        if (!res.ok) {
          return {
            ok: false,
            status: 'failed',
            message: `Webhook retornou HTTP ${res.status}.`,
          };
        }

        return {
          ok: true,
          status: 'sent',
          message: 'Mensagem entregue com sucesso ao Webhook configurado.',
        };
      }

      default:
        return {
          ok: false,
          status: 'failed',
          message: 'Tipo de canal não suportado.',
        };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro de rede ao enviar mensagem.';
    return {
      ok: false,
      status: 'failed',
      message: `Falha no envio: ${msg}`,
    };
  }
}
