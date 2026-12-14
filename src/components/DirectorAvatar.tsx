import React, { useId } from 'react';
import type { DirectorAvatarId, DirectorOutfitId } from '../types/game';

export interface DirectorAvatarPreset {
  id: DirectorAvatarId;
  gender: 'Male' | 'Female';
  label: string;
  subtitle: string;
  skinBase: string;
  skinShadow: string;
  hairColor: string;
  hairHighlight: string;
  eyeColor: string;
  browStyle: 'sharp' | 'heavy' | 'arched' | 'classic';
  jawStyle: 'angular' | 'square' | 'oval' | 'sculpted';
  hairStyle:
    | 'm_swept'
    | 'm_crop_beard'
    | 'm_executive_glasses'
    | 'm_classic_goatee'
    | 'f_sleek_bob'
    | 'f_chignon_glasses'
    | 'f_layered_waves'
    | 'f_textured_lob';
  facialHair?: 'stubble' | 'beard' | 'goatee' | 'none';
  glasses?: boolean;
  earrings?: boolean;
  lipColor: string;
}

export interface DirectorOutfitPreset {
  id: DirectorOutfitId;
  label: string;
  description: string;
}

export const MALE_DIRECTOR_AVATARS: DirectorAvatarPreset[] = [
  {
    id: 'm1',
    gender: 'Male',
    label: 'The Tactician',
    subtitle: 'Sharp jawline • Swept dark hair • Light stubble',
    skinBase: '#C8926E',
    skinShadow: '#A76F4D',
    hairColor: '#1B1D24',
    hairHighlight: '#353A47',
    eyeColor: '#231A16',
    browStyle: 'sharp',
    jawStyle: 'angular',
    hairStyle: 'm_swept',
    facialHair: 'stubble',
    lipColor: '#9C6252',
  },
  {
    id: 'm2',
    gender: 'Male',
    label: 'The Veteran',
    subtitle: 'Deep tone • Cropped hair • Full groomed beard',
    skinBase: '#8C593D',
    skinShadow: '#6C4029',
    hairColor: '#14151A',
    hairHighlight: '#2D313B',
    eyeColor: '#1C130F',
    browStyle: 'heavy',
    jawStyle: 'square',
    hairStyle: 'm_crop_beard',
    facialHair: 'beard',
    lipColor: '#6D3E32',
  },
  {
    id: 'm3',
    gender: 'Male',
    label: 'The Analyst',
    subtitle: 'Salt-and-pepper • Executive fade • Rectangular glasses',
    skinBase: '#DFB599',
    skinShadow: '#BE8E71',
    hairColor: '#4B5563',
    hairHighlight: '#9CA3AF',
    eyeColor: '#2B3A42',
    browStyle: 'classic',
    jawStyle: 'angular',
    hairStyle: 'm_executive_glasses',
    facialHair: 'none',
    glasses: true,
    lipColor: '#AD7466',
  },
  {
    id: 'm4',
    gender: 'Male',
    label: 'The Strategist',
    subtitle: 'Warm wheatish tone • Side part • Defined goatee',
    skinBase: '#BA835E',
    skinShadow: '#976341',
    hairColor: '#1E1A18',
    hairHighlight: '#3E3632',
    eyeColor: '#261B15',
    browStyle: 'sharp',
    jawStyle: 'square',
    hairStyle: 'm_classic_goatee',
    facialHair: 'goatee',
    lipColor: '#8F5648',
  },
];

export const FEMALE_DIRECTOR_AVATARS: DirectorAvatarPreset[] = [
  {
    id: 'f1',
    gender: 'Female',
    label: 'The Chief Executive',
    subtitle: 'Warm tan tone • Sleek parted bob • Pearl studs',
    skinBase: '#C78F6B',
    skinShadow: '#A36B49',
    hairColor: '#1B181A',
    hairHighlight: '#3A3236',
    eyeColor: '#221714',
    browStyle: 'arched',
    jawStyle: 'sculpted',
    hairStyle: 'f_sleek_bob',
    earrings: true,
    lipColor: '#9E4C4F',
  },
  {
    id: 'f2',
    gender: 'Female',
    label: 'The Deal Maker',
    subtitle: 'Fair tone • Executive chignon • Cat-eye frames',
    skinBase: '#E2B99E',
    skinShadow: '#C29376',
    hairColor: '#3A261E',
    hairHighlight: '#634438',
    eyeColor: '#2E3B36',
    browStyle: 'sharp',
    jawStyle: 'oval',
    hairStyle: 'f_chignon_glasses',
    glasses: true,
    earrings: true,
    lipColor: '#AD5A5B',
  },
  {
    id: 'f3',
    gender: 'Female',
    label: 'The Powerhouse',
    subtitle: 'Deep espresso tone • Layered waves • Bold poise',
    skinBase: '#855338',
    skinShadow: '#643B25',
    hairColor: '#141317',
    hairHighlight: '#32303B',
    eyeColor: '#1A110E',
    browStyle: 'arched',
    jawStyle: 'sculpted',
    hairStyle: 'f_layered_waves',
    earrings: true,
    lipColor: '#7A383B',
  },
  {
    id: 'f4',
    gender: 'Female',
    label: 'The Director',
    subtitle: 'Light olive tone • Textured lob • Sharp focus',
    skinBase: '#CFA07E',
    skinShadow: '#AC7C5B',
    hairColor: '#261C19',
    hairHighlight: '#4E3B35',
    eyeColor: '#251C16',
    browStyle: 'classic',
    jawStyle: 'oval',
    hairStyle: 'f_textured_lob',
    earrings: true,
    lipColor: '#9A4F4F',
  },
];

export const MALE_DIRECTOR_OUTFITS: DirectorOutfitPreset[] = [
  {
    id: 'black_suit_red_tie',
    label: 'Black Three-Piece Suit & Red Tie',
    description: 'Tailored black jacket, waistcoat vest, crisp shirt & crimson tie',
  },
  {
    id: 'white_shirt_red_tie',
    label: 'White Shirt & Red Tie',
    description: 'Sharp white button-down executive shirt paired with crimson silk tie',
  },
  {
    id: 'brown_leather_jacket',
    label: 'Brown Leather Jacket over Black Tee',
    description: 'Structured chestnut leather jacket layered over a matte black crew tee',
  },
  {
    id: 'sports_jacket',
    label: 'Sports Jacket',
    description: 'Navy-slate tailored sports blazer over an open-collar Oxford shirt',
  },
];

export const FEMALE_DIRECTOR_OUTFITS: DirectorOutfitPreset[] = [
  {
    id: 'black_suit_red_tie',
    label: 'Black Three-Piece Suit & Red Tie',
    description: 'Tailored black blazer, fitted vest, crisp blouse collar & red tie',
  },
  {
    id: 'white_shirt_red_tie',
    label: 'White Shirt & Red Tie',
    description: 'Tailored white executive button-down with sharp red silk tie',
  },
  {
    id: 'sleeveless_top',
    label: 'Sleeveless Top',
    description: 'Refined high-neck tailored sleeveless executive top',
  },
  {
    id: 'sports_jacket',
    label: 'Sports Jacket',
    description: 'Structured navy-slate sports blazer over a crisp cream blouse',
  },
];

export function getDirectorAvatarsForGender(gender: 'Male' | 'Female'): DirectorAvatarPreset[] {
  return gender === 'Female' ? FEMALE_DIRECTOR_AVATARS : MALE_DIRECTOR_AVATARS;
}

export function getDirectorOutfitsForGender(gender: 'Male' | 'Female'): DirectorOutfitPreset[] {
  return gender === 'Female' ? FEMALE_DIRECTOR_OUTFITS : MALE_DIRECTOR_OUTFITS;
}

function getAvatarPreset(
  gender: 'Male' | 'Female',
  avatarId?: string
): DirectorAvatarPreset {
  const list = getDirectorAvatarsForGender(gender);
  return list.find((a) => a.id === avatarId) ?? list[0];
}

interface DirectorAvatarProps {
  gender: 'Male' | 'Female';
  avatarId?: DirectorAvatarId | string;
  outfitId?: DirectorOutfitId | string;
  framing?: 'bust' | 'icon';
  className?: string;
}

/**
 * Mature adult Head-to-Torso Director portrait renderer.
 * Used strictly for the user's Director of Cricket profile (never for players).
 */
export const DirectorAvatar: React.FC<DirectorAvatarProps> = ({
  gender,
  avatarId,
  outfitId = 'black_suit_red_tie',
  framing = 'bust',
  className = 'h-10 w-10',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const preset = getAvatarPreset(gender, avatarId);
  const isFemale = gender === 'Female';

  // Ensure outfit matches valid gender set (fallback safely)
  const validOutfit: DirectorOutfitId = isFemale
    ? outfitId === 'sleeveless_top' ||
      outfitId === 'white_shirt_red_tie' ||
      outfitId === 'sports_jacket'
      ? outfitId
      : 'black_suit_red_tie'
    : outfitId === 'brown_leather_jacket' ||
      outfitId === 'white_shirt_red_tie' ||
      outfitId === 'sports_jacket'
    ? outfitId
    : 'black_suit_red_tie';

  const viewBox = framing === 'icon' ? '22 10 136 146' : '0 0 180 220';

  const renderBackHair = () => {
    switch (preset.hairStyle) {
      case 'f_sleek_bob':
        return (
          <path
            d="M48 64 C44 96, 46 122, 56 132 L124 132 C134 122, 136 96, 132 64 C130 34, 50 34, 48 64 Z"
            fill={preset.hairColor}
          />
        );
      case 'f_chignon_glasses':
        return (
          <>
            <circle cx="90" cy="30" r="16" fill={preset.hairColor} />
            <ellipse cx="90" cy="27" rx="11" ry="7" fill={preset.hairHighlight} opacity="0.35" />
            <path
              d="M52 60 C52 32, 128 32, 128 60 L124 92 L56 92 Z"
              fill={preset.hairColor}
            />
          </>
        );
      case 'f_layered_waves':
        return (
          <path
            d="M44 68 C38 104, 42 138, 54 152 L126 152 C138 138, 142 104, 136 68 C132 30, 48 30, 44 68 Z"
            fill={preset.hairColor}
          />
        );
      case 'f_textured_lob':
        return (
          <path
            d="M46 66 C42 98, 45 130, 55 140 L125 140 C135 130, 138 98, 134 66 C130 32, 50 32, 46 66 Z"
            fill={preset.hairColor}
          />
        );
      default:
        return null;
    }
  };

  const renderFrontHair = () => {
    switch (preset.hairStyle) {
      case 'm_swept':
        return (
          <g>
            <path
              d="M53 71 C51 44, 65 25, 92 25 C119 25, 129 44, 127 71 C124 57, 118 48, 108 46 C94 43, 76 47, 65 53 C59 56, 55 63, 53 71 Z"
              fill={preset.hairColor}
            />
            <path
              d="M68 37 C82 30, 104 30, 117 40"
              stroke={preset.hairHighlight}
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
              opacity="0.65"
            />
          </g>
        );
      case 'm_crop_beard':
        return (
          <path
            d="M54 68 C53 40, 67 27, 90 27 C113 27, 127 40, 126 68 C122 52, 114 45, 90 45 C66 45, 58 52, 54 68 Z"
            fill={preset.hairColor}
          />
        );
      case 'm_executive_glasses':
        return (
          <g>
            <path
              d="M54 69 C53 41, 66 26, 91 26 C116 26, 127 42, 126 69 C123 54, 116 45, 102 44 C85 43, 70 46, 61 52 C56 56, 55 62, 54 69 Z"
              fill={preset.hairColor}
            />
            <path
              d="M55 62 C55 54, 57 48, 60 45"
              stroke={preset.hairHighlight}
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M125 62 C125 54, 123 48, 120 45"
              stroke={preset.hairHighlight}
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        );
      case 'm_classic_goatee':
        return (
          <path
            d="M53 70 C52 43, 66 27, 90 27 C114 27, 128 43, 127 70 C123 54, 114 48, 99 46 C82 44, 65 48, 53 70 Z"
            fill={preset.hairColor}
          />
        );
      case 'f_sleek_bob':
        return (
          <g>
            <path
              d="M53 72 C53 40, 69 26, 90 26 C111 26, 127 40, 127 72 C122 53, 109 44, 96 42 C84 44, 65 51, 53 72 Z"
              fill={preset.hairColor}
            />
            <path
              d="M74 35 C86 30, 104 32, 114 40"
              stroke={preset.hairHighlight}
              strokeWidth="2.2"
              fill="none"
              opacity="0.55"
            />
          </g>
        );
      case 'f_chignon_glasses':
        return (
          <path
            d="M54 70 C54 41, 68 29, 90 29 C112 29, 126 41, 126 70 C121 51, 106 43, 90 43 C74 43, 59 51, 54 70 Z"
            fill={preset.hairColor}
          />
        );
      case 'f_layered_waves':
        return (
          <g>
            <path
              d="M51 74 C52 40, 68 25, 90 25 C112 25, 128 40, 129 74 C122 52, 110 43, 95 42 C78 43, 61 52, 51 74 Z"
              fill={preset.hairColor}
            />
            <path
              d="M52 72 C48 92, 48 112, 55 128"
              stroke={preset.hairHighlight}
              strokeWidth="2.5"
              fill="none"
              opacity="0.4"
            />
          </g>
        );
      case 'f_textured_lob':
        return (
          <path
            d="M52 73 C53 40, 69 26, 92 26 C113 26, 128 40, 128 73 C121 53, 108 45, 98 44 C82 43, 65 51, 52 73 Z"
            fill={preset.hairColor}
          />
        );
    }
  };

  const renderFacialHair = () => {
    if (isFemale || !preset.facialHair || preset.facialHair === 'none') return null;
    if (preset.facialHair === 'stubble') {
      return (
        <path
          d="M59 86 C60 105, 73 119, 90 121 C107 119, 120 105, 121 86 C119 101, 108 114, 90 116 C72 114, 61 101, 59 86 Z"
          fill={preset.hairColor}
          opacity="0.22"
        />
      );
    }
    if (preset.facialHair === 'beard') {
      return (
        <g>
          <path
            d="M56 80 C56 105, 70 123, 90 124 C110 123, 124 105, 124 80 C121 91, 114 98, 104 99 C98 99, 95 96, 90 96 C85 96, 82 99, 76 99 C66 98, 59 91, 56 80 Z"
            fill={preset.hairColor}
            opacity="0.9"
          />
          <path
            d="M78 96 Q90 92 102 96"
            stroke={preset.hairColor}
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );
    }
    // Goatee
    return (
      <g>
        <path
          d="M79 97 Q90 94 101 97"
          stroke={preset.hairColor}
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M78 106 C80 117, 84 121, 90 121 C96 121, 100 117, 102 106 C97 110, 83 110, 78 106 Z"
          fill={preset.hairColor}
          opacity="0.88"
        />
      </g>
    );
  };

  const renderOutfit = () => {
    const chestTop = isFemale ? 144 : 140;
    const shoulderLeft = isFemale ? 24 : 16;
    const shoulderRight = isFemale ? 156 : 164;

    // 1. Black Three-Piece Suit & Red Tie
    if (validOutfit === 'black_suit_red_tie') {
      return (
        <g>
          {/* Jacket Torso */}
          <path
            d={`M${shoulderLeft} 166 C${shoulderLeft + 6} 148, 46 ${chestTop}, 68 138 L112 138 C134 ${chestTop}, ${shoulderRight - 6} 148, ${shoulderRight} 166 L172 224 L8 224 Z`}
            fill="#111318"
          />
          {/* White Dress Shirt V */}
          <polygon points="69,138 111,138 90,192" fill="#F8FAFC" />
          {/* Waistcoat Vest */}
          <path
            d="M58 148 L75 182 L90 198 L105 182 L122 148 L116 224 L64 224 Z"
            fill="#1F242E"
          />
          <polygon points="71,142 90,188 109,142" fill="#F8FAFC" />
          {/* Waistcoat Buttons */}
          <circle cx="90" cy="202" r="2" fill="#64748B" />
          <circle cx="90" cy="213" r="2" fill="#64748B" />
          {/* Shirt Collar */}
          <polygon points="73,136 88,150 75,156" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.8" />
          <polygon points="107,136 92,150 105,156" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.8" />
          {/* Red Silk Tie */}
          <polygon points="86,147 94,147 93,155 87,155" fill="#B91C1C" />
          <polygon points="87,155 93,155 95,186 90,193 85,186" fill="#DC2626" />
          {/* Tailored Black Lapels */}
          <polygon points="68,138 52,152 67,196 84,186" fill="#1E222B" stroke="#090B0E" strokeWidth="0.8" />
          <polygon points="112,138 128,152 113,196 96,186" fill="#1E222B" stroke="#090B0E" strokeWidth="0.8" />
          {/* Pocket Square */}
          <polygon points="122,181 135,177 137,184 123,185" fill="#DC2626" opacity="0.9" />
        </g>
      );
    }

    // 2. White Shirt & Red Tie
    if (validOutfit === 'white_shirt_red_tie') {
      return (
        <g>
          {/* Shirt Torso */}
          <path
            d={`M${shoulderLeft + 2} 166 C${shoulderLeft + 8} 148, 48 ${chestTop}, 70 138 L110 138 C132 ${chestTop}, ${shoulderRight - 8} 148, ${shoulderRight - 2} 166 L170 224 L10 224 Z`}
            fill="#F1F5F9"
          />
          {/* Subtle Shoulder & Sleeve Shading */}
          <path d="M18 166 L44 156 L42 224 L10 224 Z" fill="#E2E8F0" opacity="0.65" />
          <path d="M162 166 L136 156 L138 224 L170 224 Z" fill="#E2E8F0" opacity="0.65" />
          {/* Center Placket & Buttons */}
          <rect x="88" y="152" width="4" height="72" fill="#E2E8F0" />
          <circle cx="90" cy="204" r="1.6" fill="#94A3B8" />
          <circle cx="90" cy="216" r="1.6" fill="#94A3B8" />
          {/* Chest Pocket */}
          <path d="M114 176 L136 176 L135 196 L115 196 Z" fill="#E2E8F0" opacity="0.55" stroke="#CBD5E1" strokeWidth="0.8" />
          {/* Collar */}
          <polygon points="72,136 88,151 74,158" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
          <polygon points="108,136 92,151 106,158" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
          {/* Red Tie */}
          <polygon points="85,147 95,147 93,156 87,156" fill="#B91C1C" />
          <polygon points="87,156 93,156 96,204 90,213 84,204" fill="#DC2626" />
        </g>
      );
    }

    // 3a. Male: Brown Leather Jacket over Black Tee
    if (!isFemale && validOutfit === 'brown_leather_jacket') {
      return (
        <g>
          {/* Jacket Outer */}
          <path
            d="M16 166 C22 148, 46 140, 68 138 L112 138 C134 140, 158 148, 164 166 L172 224 L8 224 Z"
            fill="#6B3E26"
          />
          {/* Black Crew Tee Underneath */}
          <path d="M68 138 C76 153, 104 153, 112 138 L108 224 L72 224 Z" fill="#121418" />
          <path d="M69 141 C77 156, 103 156, 111 141" stroke="#272A33" strokeWidth="2" fill="none" />
          {/* Leather Collar & Lapels */}
          <polygon points="67,138 48,154 63,182 74,158" fill="#522D1A" stroke="#3D2011" strokeWidth="1" />
          <polygon points="113,138 132,154 117,182 106,158" fill="#522D1A" stroke="#3D2011" strokeWidth="1" />
          {/* Vertical Zip & Chest Seams */}
          <line x1="72" y1="158" x2="72" y2="224" stroke="#8C583B" strokeWidth="1.5" />
          <line x1="108" y1="158" x2="108" y2="224" stroke="#8C583B" strokeWidth="1.5" />
          <line x1="115" y1="184" x2="138" y2="184" stroke="#3D2011" strokeWidth="2" />
          <path d="M22 172 L52 162" stroke="#8C583B" strokeWidth="1.2" opacity="0.6" />
          <path d="M158 172 L128 162" stroke="#8C583B" strokeWidth="1.2" opacity="0.6" />
        </g>
      );
    }

    // 3b. Female: Sleeveless Top
    if (isFemale && validOutfit === 'sleeveless_top') {
      return (
        <g>
          {/* Exposed Shoulders / Upper Arms */}
          <path
            d="M24 166 C28 149, 44 143, 66 139 L114 139 C136 143, 152 149, 156 166 L165 224 L15 224 Z"
            fill={preset.skinBase}
          />
          <path
            d="M24 166 C28 153, 36 147, 50 144 L44 224 L15 224 Z"
            fill={preset.skinShadow}
            opacity="0.35"
          />
          <path
            d="M156 166 C152 153, 144 147, 130 144 L136 224 L165 224 Z"
            fill={preset.skinShadow}
            opacity="0.35"
          />
          {/* Tailored High-Neck Sleeveless Executive Top */}
          <path
            d="M54 144 L72 138 C82 146, 98 146, 108 138 L126 144 C121 166, 123 190, 128 224 L52 224 C57 190, 59 166, 54 144 Z"
            fill="#7F1D2C"
          />
          {/* Subtle Collar Drape & Seaming */}
          <path
            d="M68 142 C80 152, 100 152, 112 142"
            stroke="#9F2C3E"
            strokeWidth="2.5"
            fill="none"
          />
          <path d="M62 158 L60 224" stroke="#5E121E" strokeWidth="1" opacity="0.6" />
          <path d="M118 158 L120 224" stroke="#5E121E" strokeWidth="1" opacity="0.6" />
        </g>
      );
    }

    // 4. Sports Jacket (Both Genders)
    return (
      <g>
        {/* Tailored Navy-Slate Blazer */}
        <path
          d={`M${shoulderLeft} 166 C${shoulderLeft + 6} 148, 46 ${chestTop}, 68 138 L112 138 C134 ${chestTop}, ${shoulderRight - 6} 148, ${shoulderRight} 166 L172 224 L8 224 Z`}
          fill="#1E3A5F"
        />
        {/* Open-Collar Shirt Underneath */}
        <polygon points="70,138 110,138 90,196" fill="#E0F2FE" />
        {/* Open Shirt Collar */}
        <polygon points="71,137 86,156 76,164" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="0.8" />
        <polygon points="109,137 94,156 104,164" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="0.8" />
        {/* Textured Sports Jacket Lapels */}
        <polygon points="68,138 51,155 68,200 88,195" fill="#274C77" stroke="#152B47" strokeWidth="0.8" />
        <polygon points="112,138 129,155 112,200 92,195" fill="#274C77" stroke="#152B47" strokeWidth="0.8" />
        {/* Jacket Button & Pocket */}
        <circle cx="90" cy="208" r="2.6" fill="#0F172A" />
        <polygon points="118,183 136,180 137,185 119,187" fill="#F8FAFC" opacity="0.85" />
      </g>
    );
  };

  // Mature Adult Facial Structure
  const jawPath =
    preset.jawStyle === 'square'
      ? 'M55 70 C55 44, 68 32, 90 32 C112 32, 125 44, 125 70 L124 94 C123 111, 108 122, 90 123 C72 122, 57 111, 56 94 Z'
      : preset.jawStyle === 'angular'
      ? 'M56 70 C56 44, 68 32, 90 32 C112 32, 124 44, 124 70 L121 93 C118 110, 103 122, 90 123 C77 122, 62 110, 59 93 Z'
      : preset.jawStyle === 'sculpted'
      ? 'M57 70 C57 44, 69 33, 90 33 C111 33, 123 44, 123 70 L120 92 C116 108, 102 119, 90 120 C78 119, 64 108, 60 92 Z'
      : 'M58 70 C58 44, 70 33, 90 33 C110 33, 122 44, 122 70 L120 93 C117 109, 103 120, 90 121 C77 120, 63 109, 60 93 Z';

  return (
    <svg
      viewBox={viewBox}
      className={className}
      aria-label={`${preset.gender} Director (${preset.label})`}
    >
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0B1220" />
        </linearGradient>
        <linearGradient id={`skin-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={preset.skinBase} />
          <stop offset="100%" stopColor={preset.skinShadow} />
        </linearGradient>
      </defs>

      {/* Studio Portrait Backdrop */}
      <rect x="0" y="0" width="180" height="220" fill={`url(#bg-${uid})`} />
      <circle cx="90" cy="82" r="70" fill="#334155" opacity="0.22" />

      {/* Back Hair Layer */}
      {renderBackHair()}

      {/* Neck & Clavicle Shadow */}
      <path d="M75 113 L105 113 L109 148 L71 148 Z" fill={preset.skinShadow} />
      <path d="M75 116 C83 125, 97 125, 105 116 L105 126 C97 132, 83 132, 75 126 Z" fill="#000000" opacity="0.16" />

      {/* Ears */}
      <ellipse cx="55" cy="81" rx="4.5" ry="9" fill={preset.skinShadow} />
      <ellipse cx="125" cy="81" rx="4.5" ry="9" fill={preset.skinShadow} />
      {preset.earrings && (
        <>
          <circle cx="54.5" cy="90" r="2.2" fill="#E2E8F0" />
          <circle cx="125.5" cy="90" r="2.2" fill="#E2E8F0" />
        </>
      )}

      {/* Adult Head & Jaw */}
      <path d={jawPath} fill={`url(#skin-${uid})`} />

      {/* Cheekbone Contouring */}
      <path d="M62 85 Q69 91 74 96" stroke={preset.skinShadow} strokeWidth="1.4" fill="none" opacity="0.45" />
      <path d="M118 85 Q111 91 106 96" stroke={preset.skinShadow} strokeWidth="1.4" fill="none" opacity="0.45" />

      {/* Mature Eyebrows */}
      {preset.browStyle === 'arched' ? (
        <>
          <path d="M65 69 Q74 63 83 67" stroke={preset.hairColor} strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M97 67 Q106 63 115 69" stroke={preset.hairColor} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </>
      ) : preset.browStyle === 'heavy' ? (
        <>
          <path d="M64 68 L83 67" stroke={preset.hairColor} strokeWidth="3.3" strokeLinecap="round" fill="none" />
          <path d="M97 67 L116 68" stroke={preset.hairColor} strokeWidth="3.3" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <>
          <path d="M65 68 Q74 65 83 67" stroke={preset.hairColor} strokeWidth="2.8" strokeLinecap="round" fill="none" />
          <path d="M97 67 Q106 65 115 68" stroke={preset.hairColor} strokeWidth="2.8" strokeLinecap="round" fill="none" />
        </>
      )}

      {/* Realistic Executive Eyes */}
      <ellipse cx="74" cy="75.5" rx="5.2" ry="2.6" fill="#F8FAFC" />
      <circle cx="74.3" cy="75.5" r="2.3" fill={preset.eyeColor} />
      <circle cx="75" cy="74.8" r="0.7" fill="#FFFFFF" />
      <path d="M68.5 74.5 Q74 71.5 79.5 74.8" stroke="#1E1815" strokeWidth="1.3" fill="none" />

      <ellipse cx="106" cy="75.5" rx="5.2" ry="2.6" fill="#F8FAFC" />
      <circle cx="105.7" cy="75.5" r="2.3" fill={preset.eyeColor} />
      <circle cx="106.4" cy="74.8" r="0.7" fill="#FFFFFF" />
      <path d="M100.5 74.8 Q106 71.5 111.5 74.5" stroke="#1E1815" strokeWidth="1.3" fill="none" />

      {/* Nose Bridge & Tip */}
      <path d="M90 71 L88.5 89 Q90 92 93.5 89.5" stroke={preset.skinShadow} strokeWidth="1.7" strokeLinecap="round" fill="none" />

      {/* Adult Mouth / Lips */}
      <path d="M81 101 Q90 99 99 101" stroke={preset.lipColor} strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <path d="M83 103.5 Q90 106.2 97 103.5" stroke={preset.lipColor} strokeWidth="1.4" strokeLinecap="round" fill="none" opacity="0.7" />

      {/* Facial Hair (for Male models) */}
      {renderFacialHair()}

      {/* Glasses */}
      {preset.glasses && (
        <g stroke="#CBD5E1" strokeWidth="1.7" fill="none">
          <rect x="64" y="70.5" width="20" height="10.5" rx="2.5" fill="#94A3B8" fillOpacity="0.12" />
          <rect x="96" y="70.5" width="20" height="10.5" rx="2.5" fill="#94A3B8" fillOpacity="0.12" />
          <line x1="84" y1="74.5" x2="96" y2="74.5" />
          <line x1="56" y1="74.5" x2="64" y2="74.5" />
          <line x1="116" y1="74.5" x2="124" y2="74.5" />
        </g>
      )}

      {/* Front Hair */}
      {renderFrontHair()}

      {/* Head-to-Mid-Torso Outfit */}
      {renderOutfit()}
    </svg>
  );
};
