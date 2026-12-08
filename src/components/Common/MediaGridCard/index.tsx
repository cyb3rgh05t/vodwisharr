import CachedImage from '@app/components/Common/CachedImage';
import Link from 'next/link';

interface MediaGridCardProps {
  href: string;
  posterPath?: string;
  badge?: React.ReactNode;
  year?: string;
  title: string;
  children: React.ReactNode;
}

export const GridPill = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center rounded-full bg-gray-600 px-2.5 py-0.5 text-xs font-semibold text-white">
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
    <div className="flex h-full flex-col overflow-hidden rounded-xl bg-gray-800 text-gray-400 shadow-md ring-1 ring-gray-700">
      <div className="relative">
        <Link href={href}>
          <a className="relative block w-full">
            <CachedImage
              src={
                posterPath
                  ? `https://image.tmdb.org/t/p/w600_and_h900_bestv2${posterPath}`
                  : '/images/overseerr_poster_not_found.png'
              }
              alt=""
              layout="responsive"
              width={600}
              height={900}
              objectFit="cover"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent px-3 pb-3 pt-16">
              {year && (
                <div className="text-xs font-medium text-gray-300">{year}</div>
              )}
              <div className="line-clamp-2 text-base font-bold leading-tight text-white">
                {title}
              </div>
            </div>
          </a>
        </Link>
        {badge && <div className="absolute left-2 top-2 z-10">{badge}</div>}
      </div>
      <div className="flex flex-1 flex-col space-y-3 border-t border-gray-700 p-3 text-sm">
        {children}
      </div>
    </div>
  );
};

export default MediaGridCard;
