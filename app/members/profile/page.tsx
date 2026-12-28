'use client'
import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Camera, Shield, Trash2, Bell, AlertTriangle, Check, Loader2, ShieldCheck, Clock } from "lucide-react";
import { useAuth } from "@/lib/use-auth";
import { createClient } from "@/lib/supabase/client";
import {
  DigestPreferenceFields,
  DEFAULT_DIGEST_PREFERENCES,
  type DigestPreferenceValue,
} from "@/components/digest/digest-preference-fields";
import { COUNTRIES } from "@/lib/constants/countries";
import { isValidGmcNumber, normaliseGmcNumber } from "@/lib/registration";
import { AcpgbiMembershipButton } from "@/components/members/acpgbi-membership-button";

const regions = [
  "North East", "North West (Mersey)", "North West (North Western)",
  "Yorkshire and the Humber", "East Midlands", "West Midlands",
  "East of England", "London", "Kent, Surrey and Sussex", "Thames Valley",
  "Wessex", "South West (Peninsula)", "South West (Severn)",
  "Scotland", "Wales", "Northern Ireland", "Republic of Ireland",
];

const trainingStages = [
  "FY1", "FY2", "CT1", "CT2", "ST3", "ST4", "ST5", "ST6", "ST7", "ST8",
  "Post-CCT", "Consultant", "SAS", "Academic", "Other",
];

const subspecialtyOptions = [
  "Cancer", "Rectal Cancer", "IBD", "Pelvic Floor", "Robotic", "Laparoscopic",
  "TAMIS", "Proctology", "Fistula", "Emergency", "Endoscopy",
];

const MemberProfile = () => {
  const { profile, user } = useAuth();
  const supabase = createClient();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savingAcpgbi, setSavingAcpgbi] = useState(false);
  const [savedAcpgbi, setSavedAcpgbi] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Form state
  const [fullName, setFullName] = useState('');
  const [hospital, setHospital] = useState('');
  const [region, setRegion] = useState('');
  const [country, setCountry] = useState('');
  const [gmcNumber, setGmcNumber] = useState('');
  const [gmcError, setGmcError] = useState('');
  const [trainingStage, setTrainingStage] = useState('');
  const [twitter, setTwitter] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [acpgbiNumber, setAcpgbiNumber] = useState('');
  const [subspecialties, setSubspecialties] = useState<string[]>([]);
  const [directorySettings, setDirectorySettings] = useState({
    visible: true,
    show_email: false,
    show_hospital: true,
    show_region: true,
    show_training_stage: true,
    show_subspecialty_interests: true,
    show_social_links: false,
    allow_messages: true,
  });

  // Round-up email preferences. Held separately from the profile row because
  // they live in digest_preferences, and are saved by their own button so a
  // half-finished profile edit can't clobber them.
  const [digestPrefs, setDigestPrefs] = useState<DigestPreferenceValue>(DEFAULT_DIGEST_PREFERENCES);
  const [digestLoading, setDigestLoading] = useState(true);
  const [savingDigest, setSavingDigest] = useState(false);
  const [savedDigest, setSavedDigest] = useState(false);
  const [digestError, setDigestError] = useState<string | null>(null);

  // International members are placed by country; UK members by deanery.
  const isInternational = (profile as any)?.member_category === 'international';

  // Load profile data
  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setHospital((profile as any).hospital || '');
      setRegion((profile as any).region || '');
      setCountry((profile as any).country || '');
      setGmcNumber((profile as any).gmc_number || '');
      setTrainingStage((profile as any).training_stage || '');
      setTwitter((profile as any).social_twitter || '');
      setLinkedin((profile as any).social_linkedin || '');
      setAcpgbiNumber((profile as any).acpgbi_number || '');
      setSubspecialties((profile as any).subspecialty_interests || []);
      if ((profile as any).directory_settings) {
        setDirectorySettings((profile as any).directory_settings);
      }
    }
  }, [profile]);

  // Load round-up preferences
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const loadDigestPrefs = async () => {
      const { data } = await supabase
        .from('digest_preferences')
        .select('frequency, include_events, include_news, include_videos, include_bulletin, include_custom, news_categories')
        .eq('user_id', user.id)
        .maybeSingle();

      if (cancelled) return;

      // A row is created by trigger at registration; falling back to the
      // defaults keeps the tab usable for anyone who predates that.
      if (data) {
        setDigestPrefs({
          frequency: data.frequency,
          includeEvents: data.include_events,
          includeNews: data.include_news,
          includeVideos: data.include_videos,
          includeBulletin: data.include_bulletin,
          includeCustom: data.include_custom,
          newsCategories: data.news_categories || [],
        });
      }
      setDigestLoading(false);
    };

    loadDigestPrefs();
    return () => { cancelled = true };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleSaveDigestPrefs = async () => {
    if (!user) return;
    setSavingDigest(true);
    setSavedDigest(false);
    setDigestError(null);

    const { error } = await supabase
      .from('digest_preferences')
      .upsert({
        user_id: user.id,
        frequency: digestPrefs.frequency,
        include_events: digestPrefs.includeEvents,
        include_news: digestPrefs.includeNews,
        include_videos: digestPrefs.includeVideos,
        include_bulletin: digestPrefs.includeBulletin,
        include_custom: digestPrefs.includeCustom,
        news_categories: digestPrefs.newsCategories,
      }, { onConflict: 'user_id' });

    setSavingDigest(false);
    if (error) {
      setDigestError('We couldn\'t save your email preferences. Please try again.');
      return;
    }
    setSavedDigest(true);
    setTimeout(() => setSavedDigest(false), 3000);
  };

  const toggleSubspecialty = (s: string) => {
    setSubspecialties((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    );
  };

  const handleSaveProfile = async () => {
    if (!user) return;

    // The GMC number is what an admin verifies a non-NHS UK account against,
    // so it has to stay a valid reference number once set.
    if (gmcNumber && !isValidGmcNumber(gmcNumber)) {
      setGmcError('Please enter a valid 7-digit GMC number.');
      return;
    }
    setGmcError('');

    setSaving(true);
    setSaved(false);

    const nameParts = fullName.trim().split(' ');

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        hospital,
        region: isInternational ? null : region || null,
        country: isInternational ? country || null : null,
        gmc_number: gmcNumber ? normaliseGmcNumber(gmcNumber) : null,
        training_stage: trainingStage || null,
        social_twitter: twitter,
        social_linkedin: linkedin,
        acpgbi_number: acpgbiNumber,
        subspecialty_interests: subspecialties,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);

    setSaving(false);
    if (!error) {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    }
  };

  const handleSaveAcpgbi = async () => {
    if (!user) return;
    setSavingAcpgbi(true);
    setSavedAcpgbi(false);

    try {
      const { data: { session } } = await supabase.auth.getSession();

      const res = await fetch('/api/membership/submit-number', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ acpgbiNumber: acpgbiNumber || null }),
      });

      if (res.ok) {
        setSavedAcpgbi(true);
        setTimeout(() => setSavedAcpgbi(false), 3000);
      }
    } catch (err) {
      console.error('Failed to submit ACPGBI number:', err);
    }

    setSavingAcpgbi(false);
  };

  const handleSavePrivacy = async () => {
    if (!user) return;
    setSaving(true);
    setSaved(false);

    const { error } = await supabase
      .from('profiles')
      .update({
        directory_settings: directorySettings,
        is_directory_visible: directorySettings.visible,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);

    setSaving(false);
    if (!error) {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    }
  };

  const handleChangePassword = async () => {
    if (!profile?.email) return;
    await supabase.auth.resetPasswordForEmail(profile.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    alert('Password reset link sent to your email.');
  };

  const initials = fullName.split(' ').map((n: string) => n[0]).join('') || '?';

  if (!profile) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 border-2 border-navy border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">My Profile</h1>
        <p className="text-muted-foreground mt-1">Manage your account and privacy settings</p>
      </div>

      <Tabs defaultValue="personal" className="w-full">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="personal">Personal Info</TabsTrigger>
          <TabsTrigger value="privacy">Privacy Settings</TabsTrigger>
          <TabsTrigger value="notifications">Email Updates</TabsTrigger>
          <TabsTrigger value="account">Account</TabsTrigger>
        </TabsList>

        {/* Personal Info */}
        <TabsContent value="personal" className="space-y-6 mt-6">
          <Card className="border">
            <CardContent className="p-6">
              <div className="flex items-center gap-4 mb-6">
                <div className="relative">
                  <div className="w-20 h-20 rounded-full bg-navy flex items-center justify-center text-navy-foreground text-xl font-bold">
                    {initials}
                  </div>
                  <button className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
                    <Camera size={14} />
                  </button>
                </div>
                <div>
                  <p className="font-semibold text-foreground">{fullName}</p>
                  <p className="text-sm text-muted-foreground">{profile.email}</p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2 sm:col-span-2">
                  <Label>Full Name</Label>
                  <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <div className="flex items-center gap-2">
                    <Input value={profile.email || ''} disabled className="flex-1" />
                    <Badge variant="outline" className="text-emerald-600 border-emerald-600 text-[10px] shrink-0">Verified</Badge>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Hospital / Place of Work</Label>
                  <Input value={hospital} onChange={(e) => setHospital(e.target.value)} />
                </div>
                {isInternational ? (
                  <div className="space-y-2">
                    <Label>Country</Label>
                    <select
                      className="h-10 w-full px-3 rounded-md border border-input bg-background text-sm"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                    >
                      <option value="">Select country...</option>
                      {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label>Region</Label>
                    <select
                      className="h-10 w-full px-3 rounded-md border border-input bg-background text-sm"
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                    >
                      <option value="">Select region...</option>
                      {regions.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                )}
                <div className="space-y-2">
                  <Label>Training Stage</Label>
                  <select
                    className="h-10 w-full px-3 rounded-md border border-input bg-background text-sm"
                    value={trainingStage}
                    onChange={(e) => setTrainingStage(e.target.value)}
                  >
                    <option value="">Select stage...</option>
                    {trainingStages.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                {!isInternational && (
                  <div className="space-y-2">
                    <Label>GMC Number</Label>
                    <Input
                      value={gmcNumber}
                      inputMode="numeric"
                      placeholder="7 digits, e.g. 1234567"
                      onChange={(e) => { setGmcNumber(e.target.value); setGmcError(''); }}
                    />
                    {gmcError ? (
                      <p className="text-xs text-destructive">{gmcError}</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Used to verify your identity if you registered with a non-NHS email.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Subspecialty Interests */}
              <div className="mt-4 space-y-2">
                <Label>Subspecialty Interests</Label>
                <div className="flex gap-2 flex-wrap">
                  {subspecialtyOptions.map((s) => (
                    <button
                      key={s}
                      onClick={() => toggleSubspecialty(s)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                        subspecialties.includes(s)
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background text-muted-foreground border-border hover:border-primary/50"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Social Links */}
              <div className="mt-4 grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Twitter / X</Label>
                  <Input value={twitter} onChange={(e) => setTwitter(e.target.value)} placeholder="@username" />
                </div>
                <div className="space-y-2">
                  <Label>LinkedIn</Label>
                  <Input value={linkedin} onChange={(e) => setLinkedin(e.target.value)} placeholder="https://linkedin.com/in/..." />
                </div>
              </div>

              <Button variant="default" size="sm" className="mt-4" onClick={handleSaveProfile} disabled={saving}>
                {saving ? (
                  <><Loader2 size={14} className="mr-2 animate-spin" /> Saving...</>
                ) : saved ? (
                  <><Check size={14} className="mr-2" /> Saved</>
                ) : (
                  'Save Changes'
                )}
              </Button>
            </CardContent>
          </Card>

          {/* ACPGBI Membership Card */}
          <Card className={`border ${!acpgbiNumber ? 'border-gold/30 bg-gold/5' : profile.role === 'trainee' ? 'border-amber-200' : 'border-emerald-200'}`}>
            <CardContent className="p-6">
              <div className="flex items-center gap-2 mb-3">
                <ShieldCheck size={18} className={!acpgbiNumber ? 'text-gold' : profile.role === 'trainee' ? 'text-amber-500' : 'text-emerald-600'} />
                <h2 className="text-lg font-semibold text-foreground">ACPGBI Membership</h2>
                {acpgbiNumber && profile.role !== 'trainee' && profile.role !== 'pending' && (
                  <Badge className="bg-emerald-600 text-emerald-50 text-[10px]">Verified</Badge>
                )}
                {acpgbiNumber && profile.role === 'trainee' && (
                  <Badge className="bg-amber-100 text-amber-800 text-[10px]">
                    <Clock size={10} className="mr-1" /> Pending Verification
                  </Badge>
                )}
              </div>

              {!acpgbiNumber ? (
                <p className="text-sm text-muted-foreground mb-4">
                  Submit your ACPGBI membership number to upgrade to Full Member status.
                  This gives you access to book in-person courses, unlimited question bank access, and more.
                </p>
              ) : profile.role === 'trainee' ? (
                <p className="text-sm text-muted-foreground mb-4">
                  Your ACPGBI number has been submitted and is pending verification.
                  You&apos;ll receive full Member access once an admin has confirmed your membership.
                </p>
              ) : (
                <p className="text-sm text-muted-foreground mb-4">
                  Your ACPGBI membership has been verified. You have full Member access.
                </p>
              )}

              <div className="flex items-center gap-3">
                <Input
                  value={acpgbiNumber}
                  onChange={(e) => setAcpgbiNumber(e.target.value)}
                  placeholder="Enter your ACPGBI membership number"
                  className="max-w-xs"
                />
                <Button
                  variant={!acpgbiNumber ? 'gold' : 'default'}
                  size="sm"
                  onClick={handleSaveAcpgbi}
                  disabled={savingAcpgbi}
                >
                  {savingAcpgbi ? (
                    <><Loader2 size={14} className="mr-2 animate-spin" /> Saving...</>
                  ) : savedAcpgbi ? (
                    <><Check size={14} className="mr-2" /> Submitted</>
                  ) : (
                    'Submit for Verification'
                  )}
                </Button>
              </div>

              {!acpgbiNumber && (
                <div className="mt-4">
                  <p className="text-xs text-muted-foreground mb-2">
                    Don&apos;t have an ACPGBI membership number yet? Membership of the Dukes&apos; Club
                    runs through ACPGBI — apply for one and come back here to submit it.
                  </p>
                  <AcpgbiMembershipButton size="sm" className="inline-block" />
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Privacy Settings */}
        <TabsContent value="privacy" className="space-y-6 mt-6">
          <Card className="border">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <Shield size={18} className="text-muted-foreground" />
                <h2 className="text-lg font-semibold text-foreground">Directory Privacy</h2>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">Show me in the members directory</p>
                  <p className="text-xs text-muted-foreground">Other members can find and connect with you</p>
                </div>
                <Switch
                  checked={directorySettings.visible}
                  onCheckedChange={(checked) => setDirectorySettings({ ...directorySettings, visible: checked })}
                />
              </div>
              {directorySettings.visible && (
                <>
                  <Separator />
                  <div className="space-y-3">
                    {[
                      { key: "show_email", label: "Show email address", desc: "Other members can see your email" },
                      { key: "show_hospital", label: "Show hospital", desc: "Display your hospital in your directory listing" },
                      { key: "show_region", label: "Show region", desc: "Display your region" },
                      { key: "show_training_stage", label: "Show training stage", desc: "Display your current training level" },
                      { key: "show_subspecialty_interests", label: "Show subspecialty interests", desc: "Display your areas of interest" },
                      { key: "show_social_links", label: "Show social links", desc: "Display your Twitter/X and LinkedIn" },
                      { key: "allow_messages", label: "Allow direct messages", desc: "Other members can send you private messages" },
                    ].map((toggle) => (
                      <div key={toggle.key} className="flex items-center justify-between">
                        <div>
                          <Label className="font-normal">{toggle.label}</Label>
                          <p className="text-[11px] text-muted-foreground">{toggle.desc}</p>
                        </div>
                        <Switch
                          checked={(directorySettings as any)[toggle.key]}
                          onCheckedChange={(checked) => setDirectorySettings({ ...directorySettings, [toggle.key]: checked })}
                        />
                      </div>
                    ))}
                  </div>
                </>
              )}
              <Button variant="default" size="sm" className="mt-2" onClick={handleSavePrivacy} disabled={saving}>
                {saving ? (
                  <><Loader2 size={14} className="mr-2 animate-spin" /> Saving...</>
                ) : saved ? (
                  <><Check size={14} className="mr-2" /> Saved</>
                ) : (
                  'Save Settings'
                )}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Email Updates */}
        <TabsContent value="notifications" className="space-y-6 mt-6">
          <Card className="border">
            <CardContent className="p-6">
              <div className="flex items-center gap-2 mb-1">
                <Bell size={18} className="text-muted-foreground" />
                <h2 className="text-lg font-semibold text-foreground">The Round-Up</h2>
              </div>
              <p className="text-sm text-muted-foreground mb-6">
                Club announcements, upcoming events, new posts, notices and videos, delivered to {profile.email}.
              </p>

              {digestLoading ? (
                <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                  <Loader2 size={14} className="animate-spin" /> Loading your preferences...
                </div>
              ) : (
                <>
                  <DigestPreferenceFields
                    value={digestPrefs}
                    onChange={(next) => { setDigestPrefs(next); setSavedDigest(false); }}
                    disabled={savingDigest}
                  />

                  {digestError && <p className="text-sm text-destructive mt-4">{digestError}</p>}

                  <Button size="sm" className="mt-6" onClick={handleSaveDigestPrefs} disabled={savingDigest}>
                    {savingDigest ? (
                      <><Loader2 size={14} className="mr-2 animate-spin" /> Saving...</>
                    ) : savedDigest ? (
                      <><Check size={14} className="mr-2" /> Saved</>
                    ) : (
                      'Save Preferences'
                    )}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="border">
            <CardContent className="p-6">
              <h3 className="text-sm font-semibold text-foreground mb-1">Account emails</h3>
              <p className="text-sm text-muted-foreground">
                Booking confirmations, certificates, password resets and admin notices are always
                sent &mdash; they&rsquo;re part of running your account and can&rsquo;t be turned off here.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Account */}
        <TabsContent value="account" className="space-y-6 mt-6">
          {/* Membership Tier */}
          <Card className="border">
            <CardContent className="p-6">
              <h2 className="text-lg font-semibold text-foreground mb-3">Membership</h2>
              <div className="flex items-center gap-3">
                <Badge className="bg-navy text-navy-foreground capitalize">{profile.role}</Badge>
                <p className="text-sm text-muted-foreground">
                  {profile.approval_status === 'approved' ? 'Full access to all features and content' : `Status: ${profile.approval_status}`}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Password */}
          <Card className="border">
            <CardContent className="p-6 space-y-3">
              <h2 className="text-lg font-semibold text-foreground">Security</h2>
              <Button variant="outline" size="sm" onClick={handleChangePassword}>
                Change Password
              </Button>
            </CardContent>
          </Card>

          {/* Delete Account */}
          <Card className="border border-destructive/20">
            <CardContent className="p-6">
              <h2 className="text-lg font-semibold text-foreground mb-2">Danger Zone</h2>
              <p className="text-sm text-muted-foreground mb-3">
                Permanently delete your account and all associated data. This action cannot be undone.
              </p>
              <Button variant="destructive" size="sm" onClick={() => setShowDeleteConfirm(true)}>
                <Trash2 size={14} className="mr-2" /> Delete Account
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Delete Confirmation */}
      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle size={18} className="text-destructive" /> Delete Account
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete your account? This will remove all your data, progress, and membership. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-3 justify-end mt-4">
            <Button variant="outline" onClick={() => setShowDeleteConfirm(false)}>Cancel</Button>
            <Button variant="destructive">Delete My Account</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MemberProfile;