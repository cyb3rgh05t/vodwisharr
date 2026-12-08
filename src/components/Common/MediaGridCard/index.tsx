import CachedImage from '@app/components/Common/CachedImage';
import Link from 'next/link';

// Wide 16:9 fanart cards, as many per row as fit
export const MEDIA_GRID_CLASSES =
  'grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-3 py-2';

// Applied inline: the aspect-ratio plugin in the Tailwind setup overrides the aspect-video class.
// Without a real height the lazy-loading placeholders collapse and all load at once.
export const GRID_CARD_RATIO = { aspectRatio: '16 / 9' } as const;

interface MediaGridCardProps {
  href: string;
  backdropPath?: string;
  posterPath?: string;
  year?: string;
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}

const MediaGridCard = ({
  href,
  backdropPath,
  posterPath,
  year,
  title,
  children,
  actions,
}: MediaGridCardProps) => {
  return (
    // The ratio is only a minimum: the card grows if the content needs more room
    <div
      className="relative flex w-full rounded-xl bg-gray-800 p-3 text-gray-400 shadow ring-1 ring-gray-700"
      style={GRID_CARD_RATIO}
    >
      <div className="absolute inset-0 z-0 overflow-hidden rounded-xl">
        {backdropPath && (
          <CachedImage
            alt=""
            src={`https://image.tmdb.org/t/p/w780${backdropPath}`}
            layout="fill"
            objectFit="cover"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'linear-gradient(135deg, rgba(17, 24, 39, 0.47) 0%, rgba(17, 24, 39, 1) 75%)',
          }}
        />
      </div>
      <div className="relative z-10 flex min-w-0 flex-1 flex-col pr-3">
        {year && <div className="text-xs font-medium text-white">{year}</div>}
        <Link href={href}>
          <a className="truncate text-base font-bold text-white hover:underline sm:text-lg">
            {title}
          </a>
        </Link>
        <div className="mt-1 flex min-w-0 flex-col space-y-1 text-sm">
          {children}
        </div>
        <div className="flex-1" />
        {actions && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
      <Link href={href}>
        <a className="relative z-10 w-24 flex-shrink-0 scale-100 transform-gpu cursor-pointer self-center overflow-hidden rounded-md shadow-sm transition duration-300 hover:scale-105 hover:shadow-md sm:w-28">
          <CachedImage
            src={
              posterPath
                ? `https://image.tmdb.org/t/p/w300${posterPath}`
                : '/images/overseerr_poster_not_found.png'
            }
            alt=""
            layout="responsive"
            width={600}
            height={900}
          />
        </a>
      </Link>
    </div>
  );
};

export default MediaGridCard;
