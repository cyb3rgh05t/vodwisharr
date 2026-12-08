import CachedImage from '@app/components/Common/CachedImage';
import Link from 'next/link';

// As many narrow columns as fit, so cards stay small on wide screens
export const MEDIA_GRID_CLASSES =
  'grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 py-2';

interface MediaGridCardProps {
  href: string;
  posterPath?: string;
  badge?: React.ReactNode;
  year?: string;
  title: string;
  children: React.ReactNode;
}

export const GridPill = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center rounded-full bg-gray-600 px-2 py-px text-[11px] font-semibold text-white">
    {children}
  </span>
);

const MediaGridCard = ({
  href,
  posterPath,
  badge,
  year,
  title,
  children,
}: MediaGridCardProps) => {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-lg bg-gray-800 text-gray-400 shadow-md ring-1 ring-gray-700">
      <div className="relative">
        <Link href={href}>
          <a className="relative block w-full">
            <CachedImage
              src={
                posterPath
                  ? `https://image.tmdb.org/t/p/w300${posterPath}`
                  : '/images/overseerr_poster_not_found.png'
              }
              alt=""
              layout="responsive"
              width={300}
              height={450}
              objectFit="cover"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent px-2 pb-2 pt-10">
              {year && (
                <div className="text-[11px] font-medium text-gray-300">
                  {year}
                </div>
              )}
              <div className="line-clamp-2 text-sm font-bold leading-tight text-white">
                {title}
              </div>
            </div>
          </a>
        </Link>
        {badge && (
          <div className="absolute left-1.5 top-1.5 z-10 origin-top-left scale-90">
            {badge}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col space-y-2 border-t border-gray-700 p-2 text-xs">
        {children}
      </div>
    </div>
  );
};

export default MediaGridCard;
