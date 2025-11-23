import React from 'react';

export default function RatingStars({ value=0, size=16 }) {
  const stars = [];
  for (let i=1;i<=5;i++) {
    stars.push(
      <i
        key={i}
        className={`bi bi-star${i <= value ? '-fill':''}`}
        style={{ color: i <= value ? '#f5c518':'#d1d5db', fontSize: size, lineHeight:1 }}
      />
    );
  }
  return <span className="fb-stars-inline" aria-label={`${value} out of 5 stars`}>{stars}</span>;
}
