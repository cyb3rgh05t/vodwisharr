import CachedImage from '@app/components/Common/CachedImage';
import Link from 'next/link';
import { useState } from 'react';

export const logoFilters = {
  blue: 'brightness(0) saturate(100%) invert(72%) sepia(35%) saturate(900%) hue-rotate(177deg)',
  gold: 'brightness(0) saturate(100%) invert(80%) sepia(45%) saturate(700%) hue-rotate(350deg)',
  silver: 'brightness(0) invert(90%)',
};

interface CompanyCardProps {
  name: string;
  image: string;
  url: string;
  imageFilter?: string;
}

const CompanyCard = ({ image, url, name, imageFilter }: CompanyCardProps) => {
  const [isHovered, setHovered] = useState(false);

  return (
    <Link href={url}>
      <a
        className={`relative flex h-32 w-56 transform-gpu cursor-pointer items-center justify-center p-8 transition duration-300 ease-in-out sm:h-36 sm:w-72 ${
          isHovered ? 'scale-105' : 'scale-100'
        } rounded-xl`}
        style={{
          background: isHovered
            ? 'linear-gradient(135deg, rgba(203, 213, 225, 0.3), rgba(148, 163, 184, 0.18))'
            : 'linear-gradient(135deg, rgba(203, 213, 225, 0.22), rgba(148, 163, 184, 0.1))',
          boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.06)',
          border: 'none',
        }}
        onMouseEnter={() => {
          setHovered(true);
        }}
        onMouseLeave={() => {
          setHovered(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            setHovered(true);
          }
        }}
        role="link"
        tabIndex={0}
      >
        <div className="relative h-full w-full">
          <CachedImage
            src={image}
            alt={name}
            className="relative z-40 h-full w-full"
            layout="fill"
            objectFit="contain"
            style={{ filter: imageFilter }}
          />
        </div>
      </a>
    </Link>
  );
};

export default CompanyCard;
