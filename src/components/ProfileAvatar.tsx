import type { CSSProperties } from 'react';
import type { HouseholdProfile } from '../types';

/**
 * A household profile's own picture: the photo set for that profile, or its
 * coloured initial when none has been set. `className` controls size and shape.
 */
export default function ProfileAvatar({
  profile,
  className = 'h-10 w-10 rounded-full text-sm',
  style,
}: {
  profile: Pick<HouseholdProfile, 'name' | 'colour' | 'photo'>;
  className?: string;
  style?: CSSProperties;
}) {
  if (profile.photo) {
    return (
      <img
        src={profile.photo}
        alt=""
        className={`keep-round object-cover shrink-0 ${className}`}
        style={style}
        referrerPolicy="no-referrer"
      />
    );
  }
  return (
    <span
      className={`keep-round text-white font-semibold grid place-items-center shrink-0 ${className}`}
      style={{ backgroundColor: profile.colour, ...style }}
    >
      {profile.name.charAt(0).toUpperCase()}
    </span>
  );
}
