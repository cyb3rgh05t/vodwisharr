import { IssueStatus, IssueType } from '@server/constants/issue';
import { MediaStatus, MediaType } from '@server/constants/media';
import { ExtraName } from '@server/constants/notification';
import { getRepository } from '@server/datasource';
import { User } from '@server/entity/User';
import { buildPreviewUrl } from '@server/lib/notifications/telegramPreview';
import type { NotificationAgentTelegram } from '@server/lib/settings';
import { getSettings, NotificationAgentKey } from '@server/lib/settings';
import logger from '@server/logger';
import axios from 'axios';
import {
  hasNotificationType,
  Notification,
  shouldSendAdminNotification,
} from '..';
import type { NotificationAgent, NotificationPayload } from './agent';
import { BaseAgent } from './agent';
import type { TelegramStrings } from './telegramStrings';
import { formatString, getTelegramStrings } from './telegramStrings';

interface TelegramLinkPreviewOptions {
  is_disabled?: boolean;
  url?: string;
  prefer_small_media?: boolean;
  show_above_text?: boolean;
}

interface TelegramMessagePayload {
  text: string;
  parse_mode: string;
  chat_id: string;
  message_thread_id: string;
  disable_notification: boolean;
  link_preview_options?: TelegramLinkPreviewOptions;
}

interface TelegramPhotoPayload {
  photo: string;
  caption: string;
  parse_mode: string;
  chat_id: string;
  message_thread_id: string;
  disable_notification: boolean;
}

const TMDB_POSTER_PATTERN =
  /^https:\/\/image\.tmdb\.org\/t\/p\/[A-Za-z0-9_]+\/[A-Za-z0-9_-]+\.(jpg|png)$/;

// Braille blank: renders as an empty line but is not trimmed by Telegram
const INVISIBLE_LINE = '\u2800';

class TelegramAgent
  extends BaseAgent<NotificationAgentTelegram>
  implements NotificationAgent
{
  private baseUrl = 'https://api.telegram.org/';

  protected getSettings(): NotificationAgentTelegram {
    if (this.settings) {
      return this.settings;
    }

    const settings = getSettings();

    return settings.notifications.agents.telegram;
  }

  public shouldSend(): boolean {
    const settings = this.getSettings();

    if (settings.enabled && settings.options.botAPI) {
      return true;
    }

    return false;
  }

  // Escapes MarkdownV2 and normalizes whitespace: a trailing line break in a
  // user's text would otherwise add an extra blank line to the post
  private escapeText(text: string | undefined): string {
    const clean = (text ?? '')
      .replace(/\r\n?/g, '\n')
      .trim()
      .replace(/\n{3,}/g, '\n\n');

    return clean.replace(/[_*[\]()~`>#+=|{}.!\\-]/g, (x) => '\\' + x);
  }

  private getIssueTypeName(s: TelegramStrings, issueType: IssueType): string {
    switch (issueType) {
      case IssueType.VIDEO:
        return s.video;
      case IssueType.AUDIO:
        return s.audio;
      case IssueType.SUBTITLES:
        return s.subtitles;
      default:
        return s.other;
    }
  }

  private getExtraLabel(s: TelegramStrings, name: string): string {
    switch (name) {
      case ExtraName.REQUESTED_SEASONS:
        return s.requestedSeasons;
      case ExtraName.PROBLEM_SEASON:
        return s.problemSeason;
      case ExtraName.PROBLEM_EPISODE:
        return s.problemEpisode;
      default:
        return name;
    }
  }

  private getTargetPath(payload: NotificationPayload): string | undefined {
    if (payload.issue) {
      return `/issues/${payload.issue.id}`;
    }

    if (payload.media) {
      return `/${payload.media.mediaType}/${payload.media.tmdbId}`;
    }

    return undefined;
  }

  // Title line; it carries the link to the app when there is no preview card
  private titleLine(payload: NotificationPayload): string {
    const { applicationUrl } = getSettings().main;
    const path = this.getTargetPath(payload);
    const title = this.escapeText(payload.subject);

    return applicationUrl && path
      ? `🎬 *[${title}](${applicationUrl}${path})*`
      : `🎬 *${title}*`;
  }

  // Small TMDB poster used for the link preview card
  private getSmallPoster(image?: string): string | undefined {
    if (!image || !TMDB_POSTER_PATTERN.test(image)) {
      return undefined;
    }

    return image.replace(/\/t\/p\/[A-Za-z0-9_]+\//, '/t/p/w342/');
  }

  private isCompactFormat(type: Notification, payload: NotificationPayload) {
    return (
      (type === Notification.MEDIA_AVAILABLE && !!payload.media) ||
      (!!payload.issue &&
        (type === Notification.ISSUE_CREATED ||
          type === Notification.ISSUE_RESOLVED ||
          type === Notification.ISSUE_REOPENED ||
          type === Notification.ISSUE_COMMENT))
    );
  }

  private isRequestFormat(type: Notification, payload: NotificationPayload) {
    return (
      !!payload.request &&
      !!payload.media &&
      (type === Notification.MEDIA_PENDING ||
        type === Notification.MEDIA_AUTO_REQUESTED ||
        type === Notification.MEDIA_APPROVED ||
        type === Notification.MEDIA_AUTO_APPROVED ||
        type === Notification.MEDIA_DECLINED ||
        type === Notification.MEDIA_FAILED)
    );
  }

  // Request updates keep the large poster; the title carries the link
  private getRequestNotificationPayload(
    type: Notification,
    payload: NotificationPayload,
    s: TelegramStrings
  ): Partial<TelegramMessagePayload | TelegramPhotoPayload> {
    let icon: string;
    let template: string;
    let status: string;

    switch (type) {
      case Notification.MEDIA_PENDING:
        icon = '⏳';
        template = s.requestPending;
        status = s.pendingApproval;
        break;
      case Notification.MEDIA_AUTO_REQUESTED:
        icon = '📤';
        template = s.requestAutoSubmitted;
        status =
          payload.media?.status === MediaStatus.PENDING
            ? s.pendingApproval
            : s.inProgress;
        break;
      case Notification.MEDIA_APPROVED:
        icon = '✅';
        template = s.requestApproved;
        status = s.inProgress;
        break;
      case Notification.MEDIA_AUTO_APPROVED:
        icon = '✅';
        template = s.requestAutoApproved;
        status = s.inProgress;
        break;
      case Notification.MEDIA_DECLINED:
        icon = '❌';
        template = s.requestDeclined;
        status = s.declined;
        break;
      default:
        icon = '⚠️';
        template = s.requestFailed;
        status = s.failed;
    }

    const heading = `${formatString(template, {
      mediaType: payload.media?.mediaType === MediaType.TV ? s.series : s.movie,
    })}${payload.request?.is4k ? ' (4K)' : ''}`;
    const lines = [
      `${icon} *${this.escapeText(heading)}*`,
      this.titleLine(payload),
      '',
    ];

    if (payload.message) {
      lines.push(this.escapeText(payload.message), '');
    }

    for (const extra of payload.extra ?? []) {
      lines.push(
        this.field('📺', this.getExtraLabel(s, extra.name), extra.value)
      );
    }

    lines.push(
      this.field(
        '👤',
        s.requestedBy,
        payload.request?.requestedBy.displayName ?? ''
      ),
      this.field('📌', s.requestStatus, status)
    );

    const text = lines.join('\n');

    return payload.image
      ? { photo: payload.image, caption: text, parse_mode: 'MarkdownV2' }
      : {
          text,
          parse_mode: 'MarkdownV2',
          link_preview_options: { is_disabled: true },
        };
  }

  // "emoji *Label:* value", with the label in bold
  private field(emoji: string, label: string, value: string): string {
    return `${emoji} *${this.escapeText(label)}:* ${this.escapeText(value)}`;
  }

  private getCompactNotificationPayload(
    type: Notification,
    payload: NotificationPayload,
    s: TelegramStrings
  ): Partial<TelegramMessagePayload | TelegramPhotoPayload> {
    const { applicationUrl } = getSettings().main;
    const { issue } = payload;
    const lines: string[] = [];

    let heading: string;
    let icon = '✅';

    if (type === Notification.MEDIA_AVAILABLE) {
      heading = `${payload.request?.is4k ? '4K ' : ''}${
        payload.media?.mediaType === MediaType.TV
          ? s.seriesAvailable
          : s.movieAvailable
      }`;
    } else if (type === Notification.ISSUE_CREATED) {
      heading = s.issueCreated;
      icon = '🚨';
    } else if (type === Notification.ISSUE_REOPENED) {
      heading = s.issueReopened;
      icon = '🔄';
    } else if (type === Notification.ISSUE_COMMENT) {
      heading = s.newComment;
      icon = '💬';
    } else {
      heading = s.issueResolved;
    }

    const path = this.getTargetPath(payload);
    const poster = this.getSmallPoster(payload.posterImage ?? payload.image);
    const hasAttachment =
      !!payload.posterImage &&
      !!payload.image &&
      payload.image !== payload.posterImage;
    // Issue attachments (e.g. screenshots) are sent as the photo itself
    const sendAttachment =
      hasAttachment && type !== Notification.ISSUE_RESOLVED;
    // Title and overview move into the preview card (small poster on the right)
    const useCard = !!poster && !!applicationUrl && !!path && !sendAttachment;

    // With a preview card, title and overview are shown in the card and the
    // heading is the first text line below it. Telegram trims leading blank
    // lines, so an invisible character keeps the gap below the card.
    if (useCard) {
      lines.push(INVISIBLE_LINE, `${icon} *${this.escapeText(heading)}*`, '');
    } else {
      lines.push(
        `${icon} *${this.escapeText(heading)}*`,
        this.titleLine(payload),
        ''
      );
    }
    let hasTextBlock = false;

    if (type === Notification.MEDIA_AVAILABLE) {
      if (payload.message && !useCard) {
        lines.push(this.escapeText(payload.message), '');
      }
    } else if (type === Notification.ISSUE_CREATED && payload.message?.trim()) {
      lines.push(`❗ ${this.escapeText(payload.message)}`);
      hasTextBlock = true;
    } else if (type === Notification.ISSUE_COMMENT) {
      if (payload.message?.trim()) {
        lines.push(`❗ ${this.escapeText(payload.message)}`);
        hasTextBlock = true;
      }

      if (payload.comment?.message) {
        lines.push(
          this.field(
            '💬',
            formatString(s.commentBy, {
              user: payload.comment.user.displayName,
            }),
            payload.comment.message
          )
        );
        hasTextBlock = true;
      }
    } else if (
      (type === Notification.ISSUE_RESOLVED ||
        type === Notification.ISSUE_REOPENED) &&
      payload.comment?.message
    ) {
      lines.push(this.field('💬', s.comment, payload.comment.message));
      hasTextBlock = true;
    }

    // Blank line between the problem/comment text and the detail fields
    if (hasTextBlock) {
      lines.push('');
    }

    if (issue) {
      lines.push(
        this.field('🏷', s.issueType, this.getIssueTypeName(s, issue.issueType))
      );
    }

    for (const extra of payload.extra ?? []) {
      lines.push(
        this.field('📺', this.getExtraLabel(s, extra.name), extra.value)
      );
    }

    if (issue) {
      lines.push(this.field('👤', s.reportedBy, issue.createdBy.displayName));

      if (type === Notification.ISSUE_RESOLVED && issue.modifiedBy) {
        lines.push(this.field('🛠', s.resolvedBy, issue.modifiedBy.displayName));
      }

      if (type === Notification.ISSUE_REOPENED && issue.modifiedBy) {
        lines.push(
          this.field('🔄', s.reopenedBy, issue.modifiedBy.displayName)
        );
      }
    } else if (payload.request) {
      lines.push(
        this.field('👤', s.requestedBy, payload.request.requestedBy.displayName)
      );
    }

    const text = lines.join('\n');

    if (sendAttachment) {
      return {
        photo: payload.image,
        caption: text,
        parse_mode: 'MarkdownV2',
      };
    }

    if (useCard && applicationUrl && path && poster) {
      return {
        text,
        parse_mode: 'MarkdownV2',
        link_preview_options: {
          url: buildPreviewUrl(applicationUrl, {
            title: payload.subject,
            site: getSettings().main.applicationTitle,
            desc:
              type === Notification.MEDIA_AVAILABLE
                ? payload.message ?? ''
                : '',
            img: poster,
            to: path,
          }),
          prefer_small_media: true,
          show_above_text: true,
        },
      };
    }
    // Without a public application URL there is no preview page, so fall back to the full poster
    if (poster && type !== Notification.ISSUE_RESOLVED && payload.image) {
      return {
        photo: payload.image,
        caption: text,
        parse_mode: 'MarkdownV2',
      };
    }

    return {
      text,
      parse_mode: 'MarkdownV2',
      link_preview_options: { is_disabled: true },
    };
  }

  private getNotificationPayload(
    type: Notification,
    payload: NotificationPayload
  ): Partial<TelegramMessagePayload | TelegramPhotoPayload> {
    const s = getTelegramStrings(getSettings().main.locale);

    if (this.isCompactFormat(type, payload)) {
      return this.getCompactNotificationPayload(type, payload, s);
    }

    if (this.isRequestFormat(type, payload)) {
      return this.getRequestNotificationPayload(type, payload, s);
    }

    /* eslint-disable no-useless-escape */
    let message = `\*${this.escapeText(
      payload.event ? `${payload.event} - ${payload.subject}` : payload.subject
    )}\*`;
    if (payload.message) {
      message += `\n${this.escapeText(payload.message)}`;
    }

    if (payload.request) {
      message += `\n\n\*${this.escapeText(s.requestedBy)}:\* ${this.escapeText(
        payload.request?.requestedBy.displayName
      )}`;

      let status = '';
      switch (type) {
        case Notification.MEDIA_AUTO_REQUESTED:
          status =
            payload.media?.status === MediaStatus.PENDING
              ? s.pendingApproval
              : s.inProgress;
          break;
        case Notification.MEDIA_PENDING:
          status = s.pendingApproval;
          break;
        case Notification.MEDIA_APPROVED:
        case Notification.MEDIA_AUTO_APPROVED:
          status = s.inProgress;
          break;
        case Notification.MEDIA_AVAILABLE:
          status = s.available;
          break;
        case Notification.MEDIA_DECLINED:
          status = s.declined;
          break;
        case Notification.MEDIA_FAILED:
          status = s.failed;
          break;
      }

      if (status) {
        message += `\n\*${this.escapeText(
          s.requestStatus
        )}:\* ${this.escapeText(status)}`;
      }
    }

    if (payload.issue) {
      message += `\n\n\*${this.escapeText(s.reportedBy)}:\* ${this.escapeText(
        payload.issue.createdBy.displayName
      )}`;
      message += `\n\*${this.escapeText(s.issueType)}:\* ${this.escapeText(
        this.getIssueTypeName(s, payload.issue.issueType)
      )}`;
      message += `\n\*${this.escapeText(s.issueStatus)}:\* ${this.escapeText(
        payload.issue.status === IssueStatus.OPEN ? s.open : s.resolved
      )}`;
    }

    if (payload.comment?.message) {
      message += `\n\n\*${this.escapeText(
        formatString(s.commentBy, { user: payload.comment.user.displayName })
      )}:\* ${this.escapeText(payload.comment.message)}`;
    }

    for (const extra of payload.extra ?? []) {
      message += `\n\*${this.escapeText(
        this.getExtraLabel(s, extra.name)
      )}:\* ${this.escapeText(extra.value)}`;
    }
    /* eslint-enable */

    return payload.image
      ? {
          photo: payload.image,
          caption: message,
          parse_mode: 'MarkdownV2',
        }
      : {
          text: message,
          parse_mode: 'MarkdownV2',
        };
  }

  public async send(
    type: Notification,
    payload: NotificationPayload
  ): Promise<boolean> {
    const settings = this.getSettings();
    const notificationPayload = this.getNotificationPayload(type, payload);
    const endpoint = `${this.baseUrl}bot${settings.options.botAPI}/${
      'photo' in notificationPayload ? 'sendPhoto' : 'sendMessage'
    }`;

    // Send system notification
    if (
      payload.notifySystem &&
      hasNotificationType(type, settings.types ?? 0) &&
      settings.options.chatId
    ) {
      logger.debug('Sending Telegram notification', {
        label: 'Notifications',
        type: Notification[type],
        subject: payload.subject,
      });

      try {
        await axios.post(endpoint, {
          ...notificationPayload,
          chat_id: settings.options.chatId,
          message_thread_id: settings.options.messageThreadId,
          disable_notification: !!settings.options.sendSilently,
        } as TelegramMessagePayload | TelegramPhotoPayload);
      } catch (e) {
        logger.error('Error sending Telegram notification', {
          label: 'Notifications',
          type: Notification[type],
          subject: payload.subject,
          errorMessage: e.message,
          response: e.response?.data,
        });

        return false;
      }
    }

    if (payload.notifyUser) {
      if (
        payload.notifyUser.settings?.hasNotificationType(
          NotificationAgentKey.TELEGRAM,
          type
        ) &&
        payload.notifyUser.settings?.telegramChatId &&
        payload.notifyUser.settings.telegramChatId !== settings.options.chatId
      ) {
        logger.debug('Sending Telegram notification', {
          label: 'Notifications',
          recipient: payload.notifyUser.displayName,
          type: Notification[type],
          subject: payload.subject,
        });

        try {
          await axios.post(endpoint, {
            ...notificationPayload,
            chat_id: payload.notifyUser.settings.telegramChatId,
            message_thread_id:
              payload.notifyUser.settings.telegramChatId ===
              settings.options.chatId
                ? settings.options.messageThreadId
                : undefined,
            disable_notification:
              !!payload.notifyUser.settings.telegramSendSilently,
          } as TelegramMessagePayload | TelegramPhotoPayload);
        } catch (e) {
          logger.error('Error sending Telegram notification', {
            label: 'Notifications',
            recipient: payload.notifyUser.displayName,
            type: Notification[type],
            subject: payload.subject,
            errorMessage: e.message,
            response: e.response?.data,
          });

          return false;
        }
      }
    }

    if (payload.notifyAdmin) {
      const userRepository = getRepository(User);
      const users = await userRepository.find();

      await Promise.all(
        users
          .filter(
            (user) =>
              user.settings?.hasNotificationType(
                NotificationAgentKey.TELEGRAM,
                type
              ) && shouldSendAdminNotification(type, user, payload)
          )
          .map(async (user) => {
            if (
              user.settings?.telegramChatId &&
              user.settings.telegramChatId !== settings.options.chatId
            ) {
              logger.debug('Sending Telegram notification', {
                label: 'Notifications',
                recipient: user.displayName,
                type: Notification[type],
                subject: payload.subject,
              });

              try {
                await axios.post(endpoint, {
                  ...notificationPayload,
                  chat_id: user.settings.telegramChatId,
                  message_thread_id:
                    user.settings.telegramChatId === settings.options.chatId
                      ? settings.options.messageThreadId
                      : undefined,
                  disable_notification: !!user.settings?.telegramSendSilently,
                } as TelegramMessagePayload | TelegramPhotoPayload);
              } catch (e) {
                logger.error('Error sending Telegram notification', {
                  label: 'Notifications',
                  recipient: user.displayName,
                  type: Notification[type],
                  subject: payload.subject,
                  errorMessage: e.message,
                  response: e.response?.data,
                });

                return false;
              }
            }
          })
      );
    }

    return true;
  }
}

export default TelegramAgent;
