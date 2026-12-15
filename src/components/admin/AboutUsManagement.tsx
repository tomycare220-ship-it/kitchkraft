import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Save,
  CheckCircle2,
  AlertCircle,
  Eye,
  Plus,
  Trash2,
  MoveUp,
  MoveDown,
  Upload,
  Image as ImageIcon,
  Award,
  Layers,
  Target,
  Sliders,
  MessageSquare,
  ShieldCheck,
  Star,
  ExternalLink,
  RefreshCw,
  Clock,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { AboutUsData, CertificateItem, WorkProcessStep, ApproachCard, ClientReview, UserSession } from '../../types';
import { api } from '../../utils/api';
import { initialAboutData } from '../../data/initialAboutData';

interface AboutUsManagementProps {
  currentUser: UserSession;
  onNavigateWebsite?: (view: string) => void;
}

type SubTab = 'hero' | 'process' | 'certificates' | 'vision-mission' | 'approach' | 'reviews' | 'visibility';

export const AboutUsManagement: React.FC<AboutUsManagementProps> = ({
  currentUser,
  onNavigateWebsite,
}) => {
  const [data, setData] = useState<AboutUsData>(initialAboutData);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('hero');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Load current data from server
  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.getAboutData();
      if (res) {
        setData(res);
      }
    } catch (err: any) {
      console.warn('Could not fetch server data, loaded default:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const showNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setStatusMsg({ type, text });
    setTimeout(() => setStatusMsg(null), 4000);
  };

  const handleSaveAndPublish = async () => {
    setSaving(true);
    try {
      const updated = await api.updateAboutData(data, currentUser.name || 'Admin');
      setData(updated);
      showNotification('About Us page updated and published live successfully!');
    } catch (err: any) {
      showNotification(err.message || 'Failed to save changes', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Helper for image upload to base64
  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    callback: (base64Url: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showNotification('File size exceeds 5MB limit', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (result) {
        callback(result);
        showNotification('Image uploaded successfully. Click Save Changes to publish.');
      }
    };
    reader.readAsDataURL(file);
  };

  // --- Sub-section handlers ---

  // 1. Process Steps
  const handleUpdateStep = (index: number, updates: Partial<WorkProcessStep>) => {
    const newSteps = [...data.workProcess.steps];
    newSteps[index] = { ...newSteps[index], ...updates };
    setData({
      ...data,
      workProcess: { ...data.workProcess, steps: newSteps },
    });
  };

  const handleAddStep = () => {
    const newStep: WorkProcessStep = {
      id: `wp-${Date.now()}`,
      stepNumber: String(data.workProcess.steps.length + 1).padStart(2, '0'),
      title: 'New Process Step',
      description: 'Detail the operational or engineering procedure involved in this step.',
      iconName: 'DraftingCompass',
      enabled: true,
      order: data.workProcess.steps.length + 1,
    };
    setData({
      ...data,
      workProcess: {
        ...data.workProcess,
        steps: [...data.workProcess.steps, newStep],
      },
    });
  };

  const handleMoveStep = (index: number, direction: 'up' | 'down') => {
    const newSteps = [...data.workProcess.steps];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= newSteps.length) return;

    const temp = newSteps[index];
    newSteps[index] = newSteps[targetIdx];
    newSteps[targetIdx] = temp;

    // re-assign order & step numbers
    newSteps.forEach((s, idx) => {
      s.order = idx + 1;
      s.stepNumber = String(idx + 1).padStart(2, '0');
    });

    setData({
      ...data,
      workProcess: { ...data.workProcess, steps: newSteps },
    });
  };

  const handleDeleteStep = (index: number) => {
    const newSteps = data.workProcess.steps.filter((_, i) => i !== index);
    newSteps.forEach((s, idx) => {
      s.order = idx + 1;
      s.stepNumber = String(idx + 1).padStart(2, '0');
    });
    setData({
      ...data,
      workProcess: { ...data.workProcess, steps: newSteps },
    });
  };

  // 2. Certificates
  const handleUpdateCert = (index: number, updates: Partial<CertificateItem>) => {
    const newCerts = [...data.certificates.items];
    newCerts[index] = { ...newCerts[index], ...updates };
    setData({
      ...data,
      certificates: { ...data.certificates, items: newCerts },
    });
  };

  const handleAddCert = () => {
    const newCert: CertificateItem = {
      id: `cert-${Date.now()}`,
      title: 'New Government Accreditation',
      authority: 'Issuing Ministry or Testing Body',
      registrationNumber: 'Reg/Licence No.',
      imageUrl: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=800&q=80',
      altText: 'Official Certificate Document',
      issueYear: new Date().getFullYear().toString(),
      enabled: true,
      order: data.certificates.items.length + 1,
    };
    setData({
      ...data,
      certificates: {
        ...data.certificates,
        items: [...data.certificates.items, newCert],
      },
    });
  };

  const handleMoveCert = (index: number, direction: 'up' | 'down') => {
    const newCerts = [...data.certificates.items];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= newCerts.length) return;

    const temp = newCerts[index];
    newCerts[index] = newCerts[targetIdx];
    newCerts[targetIdx] = temp;

    newCerts.forEach((c, idx) => {
      c.order = idx + 1;
    });

    setData({
      ...data,
      certificates: { ...data.certificates, items: newCerts },
    });
  };

  const handleDeleteCert = (index: number) => {
    const newCerts = data.certificates.items.filter((_, i) => i !== index);
    newCerts.forEach((c, idx) => {
      c.order = idx + 1;
    });
    setData({
      ...data,
      certificates: { ...data.certificates, items: newCerts },
    });
  };

  // 3. Approach Cards
  const handleUpdateApproach = (index: number, updates: Partial<ApproachCard>) => {
    const newCards = [...data.approach.cards];
    newCards[index] = { ...newCards[index], ...updates };
    setData({
      ...data,
      approach: { ...data.approach, cards: newCards },
    });
  };

  const handleAddApproach = () => {
    const newCard: ApproachCard = {
      id: `appr-${Date.now()}`,
      title: 'New Strategic Feature',
      description: 'Explain KitchKraft standard engineering capability or customer policy.',
      iconName: 'ShieldCheck',
      enabled: true,
      order: data.approach.cards.length + 1,
    };
    setData({
      ...data,
      approach: {
        ...data.approach,
        cards: [...data.approach.cards, newCard],
      },
    });
  };

  const handleDeleteApproach = (index: number) => {
    const newCards = data.approach.cards.filter((_, i) => i !== index);
    newCards.forEach((c, idx) => {
      c.order = idx + 1;
    });
    setData({
      ...data,
      approach: { ...data.approach, cards: newCards },
    });
  };

  // 4. Reviews
  const handleUpdateReview = (index: number, updates: Partial<ClientReview>) => {
    const newReviews = [...data.reviews.items];
    newReviews[index] = { ...newReviews[index], ...updates };
    setData({
      ...data,
      reviews: { ...data.reviews, items: newReviews },
    });
  };

  const handleAddReview = () => {
    const newRev: ClientReview = {
      id: `rev-${Date.now()}`,
      customerName: 'Client Name',
      companyName: 'Restaurant / Hotel Name',
      designation: 'Executive Chef / Owner',
      city: 'Ahmedabad, Gujarat',
      rating: 5,
      reviewText: 'KitchKraft delivered high quality commercial kitchen equipment with durable finish.',
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      projectRef: 'Commercial Kitchen Layout',
      verified: true,
      featured: false,
      status: 'Published',
      order: data.reviews.items.length + 1,
    };
    setData({
      ...data,
      reviews: {
        ...data.reviews,
        items: [newRev, ...data.reviews.items],
      },
    });
  };

  const handleDeleteReview = (index: number) => {
    const newReviews = data.reviews.items.filter((_, i) => i !== index);
    setData({
      ...data,
      reviews: { ...data.reviews, items: newReviews },
    });
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
        <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-3" />
        <p className="text-sm font-bold text-slate-700">Loading About Us Page Content...</p>
      </div>
    );
  }

  const subTabs: Array<{ id: SubTab; label: string; icon: any }> = [
    { id: 'hero', label: 'Hero & Intro', icon: Sparkles },
    { id: 'process', label: 'Work Process', icon: Layers },
    { id: 'certificates', label: 'Certificates (6)', icon: Award },
    { id: 'vision-mission', label: 'Vision & Mission', icon: Target },
    { id: 'approach', label: 'Our Approach', icon: Sliders },
    { id: 'reviews', label: 'Client Reviews', icon: MessageSquare },
    { id: 'visibility', label: 'Section Visibility', icon: Eye },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">
              Content Management System
            </span>
            <span className="inline-block px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md text-[10px] font-bold">
              Live Synchronized
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
            About Us Page CMS
          </h2>
          <p className="text-xs text-slate-500">
            Edit text, upload certificates, manage client reviews, and configure page layouts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {onNavigateWebsite && (
            <button
              onClick={() => onNavigateWebsite('about')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors border border-slate-200"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Preview Live Page</span>
            </button>
          )}

          <button
            onClick={handleSaveAndPublish}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 active:bg-blue-900 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md transition-colors"
          >
            {saving ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{saving ? 'Publishing...' : 'Save & Publish Changes'}</span>
          </button>
        </div>
      </div>

      {/* Notification banner */}
      {statusMsg && (
        <div
          className={`p-4 rounded-xl border text-xs font-bold flex items-center justify-between animate-fade-in ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600" />
            )}
            <span>{statusMsg.text}</span>
          </div>
          <button
            onClick={() => setStatusMsg(null)}
            className="text-slate-400 hover:text-slate-700"
          >
            ✕
          </button>
        </div>
      )}

      {/* Sub Tabs Navigation */}
      <div className="flex overflow-x-auto gap-2 p-1.5 bg-slate-100 rounded-2xl border border-slate-200 text-xs font-bold select-none">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ===================== TAB 1: HERO & INTRO ===================== */}
      {activeSubTab === 'hero' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-bold text-slate-900">
              Hero Banner & Company Introduction
            </h3>
            <p className="text-xs text-slate-500">
              Main introductory headline, narrative paragraphs, and commercial kitchen image.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div className="space-y-4">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Top Badge Text
                </label>
                <input
                  type="text"
                  value={data.hero.badge}
                  onChange={(e) =>
                    setData({
                      ...data,
                      hero: { ...data.hero, badge: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-semibold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Main Headline (H1)
                </label>
                <input
                  type="text"
                  value={data.hero.heading}
                  onChange={(e) =>
                    setData({
                      ...data,
                      hero: { ...data.hero, heading: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Primary Introduction Paragraph
                </label>
                <textarea
                  rows={4}
                  value={data.hero.paragraphs[0] || ''}
                  onChange={(e) => {
                    const pars = [...data.hero.paragraphs];
                    pars[0] = e.target.value;
                    setData({
                      ...data,
                      hero: { ...data.hero, paragraphs: pars },
                    });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 leading-relaxed"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Secondary Paragraph (Fabrication, Planning & Support)
                </label>
                <textarea
                  rows={3}
                  value={data.hero.paragraphs[1] || ''}
                  onChange={(e) => {
                    const pars = [...data.hero.paragraphs];
                    pars[1] = e.target.value;
                    setData({
                      ...data,
                      hero: { ...data.hero, paragraphs: pars },
                    });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    CTA Button Text
                  </label>
                  <input
                    type="text"
                    value={data.hero.primaryCtaText}
                    onChange={(e) =>
                      setData({
                        ...data,
                        hero: { ...data.hero, primaryCtaText: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    CTA Button Target Link
                  </label>
                  <input
                    type="text"
                    value={data.hero.primaryCtaLink}
                    onChange={(e) =>
                      setData({
                        ...data,
                        hero: { ...data.hero, primaryCtaLink: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Hero Image Preview & Replacement */}
            <div className="space-y-4 bg-slate-50 p-5 rounded-2xl border border-slate-200">
              <label className="font-bold text-slate-700 block">
                Commercial Kitchen Showcase Image
              </label>

              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white shadow-xs">
                <img
                  src={data.hero.imageUrl}
                  alt="Hero Preview"
                  className="w-full h-52 object-cover"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-600 block mb-1">
                  Image URL
                </label>
                <input
                  type="text"
                  value={data.hero.imageUrl}
                  onChange={(e) =>
                    setData({
                      ...data,
                      hero: { ...data.hero, imageUrl: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-600 block mb-1">
                  Or Upload New Image
                </label>
                <label className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-dashed border-slate-300 hover:border-blue-500 rounded-xl cursor-pointer transition-colors text-slate-600 font-bold">
                  <Upload className="w-4 h-4 text-blue-600" />
                  <span>Choose Image File (PNG/JPG)</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      handleFileUpload(e, (url) =>
                        setData({
                          ...data,
                          hero: { ...data.hero, imageUrl: url },
                        })
                      )
                    }
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 2: WORK PROCESS ===================== */}
      {activeSubTab === 'process' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Our Work Process (6 Steps)
              </h3>
              <p className="text-xs text-slate-500">
                Reorder, edit, enable/disable, or add new steps to the interactive process grid.
              </p>
            </div>
            <button
              onClick={handleAddStep}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold border border-blue-200"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Process Step</span>
            </button>
          </div>

          <div className="space-y-4">
            {data.workProcess.steps.map((step, idx) => (
              <div
                key={step.id || idx}
                className={`p-4 rounded-xl border transition-all ${
                  step.enabled
                    ? 'bg-white border-slate-200 shadow-xs'
                    : 'bg-slate-50/70 border-slate-200/50 opacity-60'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
                      Step {step.stepNumber}
                    </span>
                    <input
                      type="text"
                      value={step.title}
                      onChange={(e) => handleUpdateStep(idx, { title: e.target.value })}
                      className="font-bold text-slate-900 px-2 py-1 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-hidden"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Toggle enabled */}
                    <button
                      type="button"
                      onClick={() => handleUpdateStep(idx, { enabled: !step.enabled })}
                      className={`px-2.5 py-1 rounded-lg font-bold text-[11px] ${
                        step.enabled
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {step.enabled ? 'Enabled' : 'Disabled'}
                    </button>

                    {/* Move Up */}
                    <button
                      type="button"
                      onClick={() => handleMoveStep(idx, 'up')}
                      disabled={idx === 0}
                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                      title="Move Up"
                    >
                      <MoveUp className="w-4 h-4" />
                    </button>

                    {/* Move Down */}
                    <button
                      type="button"
                      onClick={() => handleMoveStep(idx, 'down')}
                      disabled={idx === data.workProcess.steps.length - 1}
                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                      title="Move Down"
                    >
                      <MoveDown className="w-4 h-4" />
                    </button>

                    {/* Delete */}
                    <button
                      type="button"
                      onClick={() => handleDeleteStep(idx)}
                      className="p-1 text-rose-500 hover:text-rose-700 ml-1"
                      title="Delete Step"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="pt-3">
                  <textarea
                    rows={2}
                    value={step.description}
                    onChange={(e) => handleUpdateStep(idx, { description: e.target.value })}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    placeholder="Step description..."
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================== TAB 3: CERTIFICATES ===================== */}
      {activeSubTab === 'certificates' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Certificates & Legal Registrations (6 Cards)
              </h3>
              <p className="text-xs text-slate-500">
                Manage ISO 9001, Trademark, MSME, GeM Portal, Startup India & Bihar certificates.
              </p>
            </div>
            <button
              onClick={handleAddCert}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold border border-blue-200"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Certificate</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {data.certificates.items.map((cert, idx) => (
              <div
                key={cert.id || idx}
                className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-xs font-bold text-blue-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                      Card #{idx + 1}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleUpdateCert(idx, { enabled: !cert.enabled })}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          cert.enabled
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {cert.enabled ? 'Visible' : 'Hidden'}
                      </button>

                      <button
                        onClick={() => handleMoveCert(idx, 'up')}
                        disabled={idx === 0}
                        className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                      >
                        <MoveUp className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleMoveCert(idx, 'down')}
                        disabled={idx === data.certificates.items.length - 1}
                        className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                      >
                        <MoveDown className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleDeleteCert(idx)}
                        className="p-1 text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Thumbnail Preview */}
                  <div className="h-36 bg-white rounded-xl border border-slate-200 flex items-center justify-center p-2 mb-3 overflow-hidden">
                    <img
                      src={cert.imageUrl}
                      alt={cert.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>

                  {/* Fields */}
                  <div className="space-y-2 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-0.5">
                        Certificate Title
                      </label>
                      <input
                        type="text"
                        value={cert.title}
                        onChange={(e) => handleUpdateCert(idx, { title: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-hidden font-bold"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-0.5">
                        Issuing Authority
                      </label>
                      <input
                        type="text"
                        value={cert.authority}
                        onChange={(e) => handleUpdateCert(idx, { authority: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-0.5">
                        Registration / Certificate Number
                      </label>
                      <input
                        type="text"
                        value={cert.registrationNumber || ''}
                        onChange={(e) => handleUpdateCert(idx, { registrationNumber: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-hidden font-mono"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-0.5">
                        Image URL
                      </label>
                      <input
                        type="text"
                        value={cert.imageUrl}
                        onChange={(e) => handleUpdateCert(idx, { imageUrl: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-hidden font-mono text-[10px]"
                      />
                    </div>

                    <div>
                      <label className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white border border-dashed border-slate-300 hover:border-blue-500 rounded-lg cursor-pointer text-slate-600 font-bold text-[11px] mt-2">
                        <Upload className="w-3.5 h-3.5 text-blue-600" />
                        <span>Upload File (Replaces Image)</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleFileUpload(e, (url) => handleUpdateCert(idx, { imageUrl: url }))
                          }
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================== TAB 4: VISION & MISSION ===================== */}
      {activeSubTab === 'vision-mission' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Vision Editor */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">Our Vision</h3>
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Heading</label>
              <input
                type="text"
                value={data.vision.heading}
                onChange={(e) =>
                  setData({
                    ...data,
                    vision: { ...data.vision, heading: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Vision Statement</label>
              <textarea
                rows={4}
                value={data.vision.content}
                onChange={(e) =>
                  setData({
                    ...data,
                    vision: { ...data.vision, content: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl leading-relaxed"
              />
            </div>

            <div className="h-44 rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
              <img
                src={data.vision.imageUrl}
                alt="Vision Preview"
                className="w-full h-full object-cover"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Vision Image URL</label>
              <input
                type="text"
                value={data.vision.imageUrl}
                onChange={(e) =>
                  setData({
                    ...data,
                    vision: { ...data.vision, imageUrl: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[10px]"
              />
            </div>

            <div>
              <label className="flex items-center justify-center gap-2 px-3 py-2 bg-slate-50 border border-dashed border-slate-300 hover:border-blue-500 rounded-xl cursor-pointer text-slate-600 font-bold">
                <Upload className="w-3.5 h-3.5 text-blue-600" />
                <span>Upload New Vision Image</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    handleFileUpload(e, (url) =>
                      setData({ ...data, vision: { ...data.vision, imageUrl: url } })
                    )
                  }
                />
              </label>
            </div>
          </div>

          {/* Mission Editor */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-slate-900 text-sm">Our Mission</h3>
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Heading</label>
              <input
                type="text"
                value={data.mission.heading}
                onChange={(e) =>
                  setData({
                    ...data,
                    mission: { ...data.mission, heading: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Mission Statement</label>
              <textarea
                rows={4}
                value={data.mission.content}
                onChange={(e) =>
                  setData({
                    ...data,
                    mission: { ...data.mission, content: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl leading-relaxed"
              />
            </div>

            <div className="h-44 rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
              <img
                src={data.mission.imageUrl}
                alt="Mission Preview"
                className="w-full h-full object-cover"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Mission Image URL</label>
              <input
                type="text"
                value={data.mission.imageUrl}
                onChange={(e) =>
                  setData({
                    ...data,
                    mission: { ...data.mission, imageUrl: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[10px]"
              />
            </div>

            <div>
              <label className="flex items-center justify-center gap-2 px-3 py-2 bg-slate-50 border border-dashed border-slate-300 hover:border-purple-500 rounded-xl cursor-pointer text-slate-600 font-bold">
                <Upload className="w-3.5 h-3.5 text-purple-600" />
                <span>Upload New Mission Image</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    handleFileUpload(e, (url) =>
                      setData({ ...data, mission: { ...data.mission, imageUrl: url } })
                    )
                  }
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 5: OUR APPROACH ===================== */}
      {activeSubTab === 'approach' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Our Approach & Engineering Philosophy
              </h3>
              <p className="text-xs text-slate-500">
                Customize approach description and the 3 core capability cards.
              </p>
            </div>
            <button
              onClick={handleAddApproach}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold border border-blue-200"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Card</span>
            </button>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Section Headline
              </label>
              <input
                type="text"
                value={data.approach.heading}
                onChange={(e) =>
                  setData({
                    ...data,
                    approach: { ...data.approach, heading: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Approach Description Text
              </label>
              <textarea
                rows={3}
                value={data.approach.content}
                onChange={(e) =>
                  setData({
                    ...data,
                    approach: { ...data.approach, content: e.target.value },
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl leading-relaxed"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
            {data.approach.cards.map((card, idx) => (
              <div
                key={card.id || idx}
                className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-3 flex flex-col justify-between text-xs"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-blue-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                      Card #{idx + 1}
                    </span>
                    <button
                      onClick={() => handleDeleteApproach(idx)}
                      className="p-1 text-rose-500 hover:text-rose-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Title
                    </label>
                    <input
                      type="text"
                      value={card.title}
                      onChange={(e) => handleUpdateApproach(idx, { title: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-bold"
                    />
                  </div>

                  <div className="mt-2">
                    <label className="font-bold text-slate-700 block mb-1">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={card.description}
                      onChange={(e) => handleUpdateApproach(idx, { description: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg leading-relaxed"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================== TAB 6: CLIENT REVIEWS ===================== */}
      {activeSubTab === 'reviews' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Client Reviews & Testimonials Carousel
              </h3>
              <p className="text-xs text-slate-500">
                Manage customer testimonials, toggle verification badge, and adjust carousel timing.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleAddReview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold border border-blue-200"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Review</span>
              </button>
            </div>
          </div>

          {/* Carousel Settings */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Autoplay Transition Interval (seconds)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="2"
                  max="15"
                  step="1"
                  value={Math.round((data.reviews.autoplaySpeed || 5000) / 1000)}
                  onChange={(e) =>
                    setData({
                      ...data,
                      reviews: {
                        ...data.reviews,
                        autoplaySpeed: Number(e.target.value) * 1000,
                      },
                    })
                  }
                  className="w-24 px-3 py-1.5 bg-white border border-slate-200 rounded-lg font-bold font-mono"
                />
                <span className="text-slate-500">Seconds between automatic slides</span>
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Autoplay Enabled
              </label>
              <button
                type="button"
                onClick={() =>
                  setData({
                    ...data,
                    reviews: {
                      ...data.reviews,
                      autoplayEnabled: !data.reviews.autoplayEnabled,
                    },
                  })
                }
                className={`px-3 py-1.5 rounded-lg font-bold ${
                  data.reviews.autoplayEnabled !== false
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {data.reviews.autoplayEnabled !== false ? 'Enabled' : 'Paused / Manual'}
              </button>
            </div>
          </div>

          {/* Reviews List */}
          <div className="space-y-4">
            {data.reviews.items.map((rev, idx) => (
              <div
                key={rev.id || idx}
                className={`p-5 rounded-2xl border transition-all text-xs ${
                  rev.status === 'Published'
                    ? 'bg-white border-slate-200 shadow-xs'
                    : 'bg-slate-50 border-slate-200 opacity-60'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-slate-900 text-sm">
                      {rev.customerName}
                    </span>
                    <span className="text-slate-400">•</span>
                    <span className="font-semibold text-blue-700">
                      {rev.companyName}
                    </span>
                    <span className="text-slate-400">({rev.city})</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Status Toggle */}
                    <select
                      value={rev.status}
                      onChange={(e) =>
                        handleUpdateReview(idx, {
                          status: e.target.value as 'Published' | 'Pending' | 'Hidden',
                        })
                      }
                      className="px-2 py-1 bg-slate-100 border border-slate-200 rounded-lg font-bold text-[11px]"
                    >
                      <option value="Published">Published</option>
                      <option value="Pending">Pending</option>
                      <option value="Hidden">Hidden</option>
                    </select>

                    {/* Verified Toggle */}
                    <button
                      type="button"
                      onClick={() => handleUpdateReview(idx, { verified: !rev.verified })}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold ${
                        rev.verified
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {rev.verified ? '✓ Verified Client' : 'Unverified'}
                    </button>

                    {/* Delete */}
                    <button
                      type="button"
                      onClick={() => handleDeleteReview(idx)}
                      className="p-1 text-rose-500 hover:text-rose-700 ml-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="pt-3 grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-8 space-y-2">
                    <label className="font-bold text-slate-700 block">
                      Review Quote
                    </label>
                    <textarea
                      rows={3}
                      value={rev.reviewText}
                      onChange={(e) => handleUpdateReview(idx, { reviewText: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg italic"
                    />
                  </div>

                  <div className="md:col-span-4 space-y-2">
                    <div>
                      <label className="font-bold text-slate-700 block mb-0.5">
                        Equipment Package
                      </label>
                      <input
                        type="text"
                        value={rev.projectRef || ''}
                        onChange={(e) => handleUpdateReview(idx, { projectRef: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-0.5">
                        Rating (Stars)
                      </label>
                      <div className="flex items-center gap-1 text-amber-400">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => handleUpdateReview(idx, { rating: star })}
                          >
                            <Star
                              className={`w-4 h-4 ${
                                star <= rev.rating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-200'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================== TAB 7: SECTION VISIBILITY ===================== */}
      {activeSubTab === 'visibility' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs text-xs">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-bold text-slate-900">
              Section Visibility & Page Architecture
            </h3>
            <p className="text-xs text-slate-500">
              Toggle any section on or off on the public About Us page.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { key: 'hero', label: '1. Hero & Company Introduction', desc: 'Heading, narrative, commercial kitchen equipment image' },
              { key: 'workProcess', label: '2. Our Work Process (6 Steps)', desc: 'Interactive step grid from consultation to continuous support' },
              { key: 'certificates', label: '3. Certificates & Registrations', desc: 'ISO 9001, Trademark, MSME, GeM, Startup India & Bihar cards' },
              { key: 'vision', label: '4. Our Vision', desc: 'Vision statement and official commercial kitchen imagery' },
              { key: 'mission', label: '5. Our Mission', desc: 'Mission statement and factory engineering imagery' },
              { key: 'approach', label: '6. Our Approach', desc: 'Planning, fabrication, and customer support capability cards' },
              { key: 'reviews', label: '7. Client Testimonials Carousel', desc: 'Auto-sliding verified client feedback carousel' },
            ].map((sec) => {
              const isVisible = data.sectionVisibility?.[sec.key as keyof typeof data.sectionVisibility] !== false;
              return (
                <div
                  key={sec.key}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-4"
                >
                  <div>
                    <h4 className="font-bold text-slate-900">{sec.label}</h4>
                    <p className="text-[11px] text-slate-500">{sec.desc}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setData({
                        ...data,
                        sectionVisibility: {
                          ...data.sectionVisibility,
                          [sec.key]: !isVisible,
                        },
                      })
                    }
                    className={`px-3 py-1.5 rounded-xl font-bold transition-colors ${
                      isVisible
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isVisible ? 'Visible' : 'Hidden'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
