import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getDictionary } from '@/lib/get-dictionary';
import { Locale } from '@/lib/i18n-config';
import { blogPosts } from '@/data/blog-posts';
import { getBlogPostBySlug, getPublishedBlogPosts } from '@/lib/blog-repository';
import { NewsletterForm } from '@/components/marketing/NewsletterForm';

export async function generateStaticParams() {
  return blogPosts.map((post) => ({
    slug: post.slug,
  }));
}

export async function generateMetadata(props: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const params = await props.params;
  const post = await getBlogPostBySlug(params.slug);
  
  if (!post) return {};
  
  return {
    title: `${post.seo.title} | Back Pocket Mysteries`,
    description: post.seo.description,
    keywords: post.seo.keywords,
    robots: post.noIndex
      ? {
          index: false,
          follow: !post.noFollow,
        }
      : undefined,
    alternates: {
      canonical: post.canonicalUrl || `https://backpocketmysteries.com/en/blog/${params.slug}`,
    },
    openGraph: {
      title: post.ogTitle || post.seo.title,
      description: post.ogDescription || post.seo.description,
      url: post.canonicalUrl || `https://backpocketmysteries.com/en/blog/${params.slug}`,
      siteName: 'Back Pocket Mysteries',
      images: [post.image],
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title: post.twitterTitle || post.ogTitle || post.seo.title,
      description: post.twitterDescription || post.ogDescription || post.seo.description,
      images: [post.image],
    },
  };
}

export default async function BlogPostPage(props: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const params = await props.params;
  const locale = params.locale;
  const [post, publishedPosts, dict] = await Promise.all([
    getBlogPostBySlug(params.slug),
    getPublishedBlogPosts(),
    getDictionary(locale as Locale),
  ]);

  if (!post) {
    notFound();
  }

  const relatedPosts = publishedPosts
    .filter((p) => p.slug !== post.slug)
    .slice(0, 2);

  const articleJsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.seo.title || post.title,
      description: post.seo.description || post.excerpt,
      image: [`https://backpocketmysteries.com${post.image}`],
      datePublished: new Date(post.publishDateIso || post.date).toISOString(),
      dateModified: new Date(post.publishDateIso || post.date).toISOString(),
      author: {
        '@type': 'Person',
        name: post.author.name,
        jobTitle: post.author.role,
      },
      publisher: {
        '@type': 'Organization',
        name: 'Back Pocket Mysteries',
        logo: {
          '@type': 'ImageObject',
          url: 'https://backpocketmysteries.com/logo-horizontal.png',
        },
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': `https://backpocketmysteries.com/${locale}/blog/${post.slug}`,
      },
      keywords: post.seo.keywords.join(', '),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://backpocketmysteries.com/en' },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://backpocketmysteries.com/en/blog' },
        { '@type': 'ListItem', position: 3, name: post.title, item: `https://backpocketmysteries.com/en/blog/${post.slug}` },
      ],
    },
  ];

  return (
    <div className="bg-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      {/* Hero Section */}
      <section className="relative h-[60vh] lg:h-[80vh] overflow-hidden">
        <Image 
          src={post.image} 
          alt={post.title} 
          fill
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-brand-dark/40 to-transparent"></div>
        
        <div className="absolute inset-0 flex items-end">
          <div className="container mx-auto px-6 pb-20 lg:pb-32">
            <div className="max-w-4xl">
              <Link 
                href={`/${locale}/blog`}
                className="inline-flex items-center gap-2 text-brand-pink font-black uppercase tracking-[0.2em] text-[10px] mb-8 hover:gap-4 transition-all"
              >
                ← Back to Gazette
              </Link>
              <div className="flex items-center gap-4 mb-6">
                <span className="px-4 py-1 bg-brand-pink text-white text-[10px] font-black uppercase tracking-widest rounded-full">
                  {post.tag}
                </span>
                <span className="text-white/60 text-[10px] font-black uppercase tracking-widest">
                  {post.date} • {post.readTime}
                </span>
              </div>
              <h1 className="text-5xl lg:text-8xl font-black text-white mb-8 tracking-tighter leading-[0.9] uppercase">
                {post.title}
              </h1>
              <p className="text-xl lg:text-2xl text-gray-300 font-bold max-w-2xl leading-relaxed">
                {post.subtitle}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="py-24 lg:py-32">
        <div className="container mx-auto px-6">
          <div className="grid lg:grid-cols-12 gap-16 lg:gap-24">
            {/* Main Content */}
            <div className="lg:col-span-8">
              <article 
                className="blog-content"
                dangerouslySetInnerHTML={{ __html: post.content }} 
              />
              
              {/* Author Bio */}
              <div className="mt-20 p-12 bg-brand-gray rounded-[3rem] border-2 border-gray-100 flex flex-col sm:flex-row items-center gap-10">
                <div className="w-24 h-24 bg-brand-pink rounded-full flex items-center justify-center text-white text-3xl font-black uppercase shrink-0">
                  {post.author.name.charAt(0)}
                </div>
                <div>
                  <h4 className="text-2xl font-black text-brand-dark uppercase tracking-tight mb-2">Written by {post.author.name}</h4>
                  <p className="text-gray-400 font-black uppercase tracking-widest text-[10px] mb-4">{post.author.role}</p>
                  <p className="text-gray-500 font-semibold leading-relaxed">
                    Bringing immersive storytelling to the modern host. Specialist in twisting plots and high-stakes drama.
                  </p>
                </div>
              </div>
            </div>

            {/* Sidebar */}
            <aside className="lg:col-span-4 space-y-12">
              <div className="sticky top-32 space-y-8">
                {/* Pre-Launch First 50 VIP Free Mystery CTA Card */}
                <div className="bg-brand-dark rounded-[3rem] p-10 text-white overflow-hidden relative shadow-2xl group border-4 border-white">
                  <div className="relative z-10">
                    <span className="inline-block px-3 py-1 bg-brand-pink text-[9px] font-black uppercase tracking-widest rounded-full mb-6 italic">
                      🎁 Pre-Launch VIP Giveaway
                    </span>
                    <h4 className="text-3xl font-black mb-4 uppercase tracking-tighter leading-none">
                      First 50 Get a <br />
                      <span className="text-brand-pink italic">Free Mystery</span>
                    </h4>
                    <p className="text-gray-300 text-sm font-bold mb-8 leading-relaxed">
                      We&apos;re putting the finishing touches on Back Pocket Mysteries! Be one of the first 50 hosts on our VIP launch list to claim a 100% FREE custom murder mystery game pack when we open the doors.
                    </p>
                    <Link href={`/${locale}/free-murder-mystery-game`} className="w-full py-4 bg-brand-pink text-white rounded-full font-black uppercase tracking-widest text-[10px] text-center block hover:bg-white hover:text-brand-pink transition-all shadow-xl">
                      Claim My Free Mystery Spot →
                    </Link>
                  </div>
                </div>

                {/* Newsletter / Waitlist Card */}
                <div className="card-branded p-10 bg-brand-gray border-2 border-gray-100">
                  <h4 className="text-xl font-black text-brand-dark uppercase tracking-tight mb-4">Join the First 50 VIP List</h4>
                  <p className="text-sm text-gray-500 font-bold mb-8 leading-relaxed">Lock in your founding host spot for a free custom mystery pack at launch + weekly hosting guides.</p>
                  <NewsletterForm 
                    placeholder="Your email"
                    buttonText="Claim VIP Spot"
                    isSidebar={true}
                  />
                </div>

                {/* Popular Holiday & Party Guides (Internal SEO Links) */}
                <div className="p-7 rounded-3xl bg-white border border-gray-100 shadow-sm space-y-4">
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                    🎄 Holiday &amp; Occasion Guides
                  </span>
                  <ul className="space-y-2.5 text-xs font-bold text-slate-700">
                    <li>
                      <Link href={`/${locale}/occasions/christmas-murder-mystery-party-games`} className="hover:text-brand-pink transition-colors flex items-center justify-between">
                        <span>Christmas Murder Mystery Parties</span>
                        <span className="text-slate-400">→</span>
                      </Link>
                    </li>
                    <li>
                      <Link href={`/${locale}/occasions/last-minute-christmas-party-games`} className="hover:text-brand-pink transition-colors flex items-center justify-between">
                        <span>Last-Minute Christmas Games (20 Mins)</span>
                        <span className="text-slate-400">→</span>
                      </Link>
                    </li>
                    <li>
                      <Link href={`/${locale}/occasions/new-years-eve-murder-mystery-party-games`} className="hover:text-brand-pink transition-colors flex items-center justify-between">
                        <span>New Year&apos;s Eve Murder Mystery</span>
                        <span className="text-slate-400">→</span>
                      </Link>
                    </li>
                    <li>
                      <Link href={`/${locale}/occasions/office-christmas-party-murder-mystery-games`} className="hover:text-brand-pink transition-colors flex items-center justify-between">
                        <span>Office Christmas Party (100% SFW)</span>
                        <span className="text-slate-400">→</span>
                      </Link>
                    </li>
                    <li>
                      <Link href={`/${locale}/occasions`} className="text-brand-pink hover:underline flex items-center justify-between pt-1">
                        <span>Browse All 17 Party Occasions</span>
                        <span>→</span>
                      </Link>
                    </li>
                  </ul>
                </div>

                {/* Live Social Share Links */}
                <div className="flex items-center justify-center gap-4">
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">Share:</span>
                  <div className="flex gap-2.5">
                    {[
                      {
                        label: 'WA',
                        title: 'Share on WhatsApp',
                        href: `https://wa.me/?text=${encodeURIComponent(`${post.title} — https://backpocketmysteries.com/${locale}/blog/${post.slug}`)}`,
                      },
                      {
                        label: 'X',
                        title: 'Share on X',
                        href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(`https://backpocketmysteries.com/${locale}/blog/${post.slug}`)}`,
                      },
                      {
                        label: 'In',
                        title: 'Share on LinkedIn',
                        href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`https://backpocketmysteries.com/${locale}/blog/${post.slug}`)}`,
                      },
                      {
                        label: 'Fb',
                        title: 'Share on Facebook',
                        href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`https://backpocketmysteries.com/${locale}/blog/${post.slug}`)}`,
                      },
                    ].map((s) => (
                      <a
                        key={s.label}
                        href={s.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={s.title}
                        aria-label={s.title}
                        className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-[10px] font-black text-brand-dark hover:bg-brand-pink hover:text-white hover:border-brand-pink transition-all"
                      >
                        {s.label}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* Recommended Posts */}
      <section className="py-24 bg-brand-gray">
        <div className="container mx-auto px-6">
          <div className="flex items-end justify-between mb-16">
            <div>
              <h2 className="text-4xl lg:text-6xl font-black text-brand-dark uppercase tracking-tighter leading-none mb-4">
                Keep <span className="text-brand-pink italic">Reading</span>
              </h2>
              <p className="text-gray-400 font-black uppercase tracking-[0.15em] text-[10px]">More stories from the world of mystery</p>
            </div>
            <Link href={`/${locale}/blog`} className="text-xs font-black uppercase tracking-widest text-brand-pink hover:text-brand-dark transition-colors">
              View all posts
            </Link>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {relatedPosts.map((post, i) => (
              <Link href={`/${locale}/blog/${post.slug}`} key={i} className="group flex flex-col lg:flex-row bg-white rounded-[2.5rem] overflow-hidden border-2 border-transparent hover:border-brand-pink transition-all shadow-lg">
                <div className="lg:w-1/3 aspect-video lg:aspect-auto relative overflow-hidden">
                  <Image 
                    src={post.image} 
                    alt={post.title} 
                    fill
                    className="object-cover group-hover:scale-110 transition-transform duration-700"
                  />
                </div>
                <div className="p-8 lg:p-10 flex flex-col justify-center lg:w-2/3">
                  <span className="text-[9px] font-black uppercase tracking-widest text-brand-pink mb-4">{post.tag}</span>
                  <h3 className="text-2xl font-black text-brand-dark mb-4 group-hover:text-brand-pink transition-colors uppercase tracking-tight leading-none">
                    {post.title}
                  </h3>
                  <div className="mt-auto flex items-center gap-3 text-[9px] font-black uppercase tracking-widest text-gray-400">
                    <span>{post.date}</span>
                    <span className="w-1 h-1 bg-gray-200 rounded-full"></span>
                    <span>{post.readTime}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
