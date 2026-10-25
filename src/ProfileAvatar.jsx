
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';

export default function ProfileAvatar({
  profile,
  className = 'avatar'
}) {
  const [url, setUrl] = useState('');

  useEffect(() => {
    let live = true;
    setUrl('');

    if (!profile?.avatar_path) return;

    async function load() {
      const { data, error } = await supabase.storage
        .from('profile-avatars')
        .createSignedUrl(profile.avatar_path, 3600);

      if (live) {
        setUrl(error ? '' : data?.signedUrl || '');
      }
    }

    load();

    return () => {
      live = false;
    };
  }, [profile?.user_id, profile?.avatar_path]);

  return (
    <div className={className}>
      {url ? (
        <img
          src={url}
          alt={`${profile.full_name || 'User'} profile picture`}
          onError={() => setUrl('')}
        />
      ) : (
        <span>
          {profile?.full_name?.trim()?.[0]?.toUpperCase() || '?'}
        </span>
      )}
    </div>
  );
}
