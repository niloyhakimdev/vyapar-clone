import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppLanguage,
  CompanySettings,
  InvoiceSettings,
  PaperSize,
  PrinterType,
  TaxMode,
  ThemeMode,
  defaultSettings,
  getDefaultTax,
  getInvoiceNumber,
  permissionLabels,
  resolveThemeMode,
  settingsPermissionKeys,
  useSettingsStore,
} from '../../store/useSettingsStore';
import { useBusinessProfileStore } from '../../store/useBusinessProfileStore';
import { pickAndCacheBusinessLogo } from '../../services/businessProfileMedia';
import { COLORS } from '../../constants/theme';

type SelectOption = { label: string; value: string };

const BLUE = '#087EA3';
const SCREEN_BLUE = '#EAF6FF';
const RED = '#D72752';
const GREEN = '#0BAF78';
const paperSizes: PaperSize[] = ['A4', 'A5', 'Thermal 58mm', 'Thermal 80mm'];
const businessTypes = ['Retail', 'Wholesale', 'Manufacturing', 'Service', 'Distribution'];
const currencies = ['BDT', 'INR', 'USD', 'SAR', 'AED'];
const timezones = ['Asia/Dhaka', 'Asia/Kolkata', 'Asia/Riyadh', 'Asia/Dubai', 'UTC'];
const paymentTerms = ['Due on receipt', 'Net 7', 'Net 15', 'Net 30', 'Advance'];
const printerTypes: PrinterType[] = ['Bluetooth', 'USB', 'Network'];
const themeModes: ThemeMode[] = ['light', 'dark', 'system'];
const primaryColors = ['#087EA3', '#0066FF', '#0F766E', '#2563EB', '#334155'];
const accentColors = ['#D72752', '#E14D45', '#F59E0B', '#16A34A', '#7C3AED'];

function useSettingsDarkMode() {
  const mode = useSettingsStore((state) => state.settings.theme.mode);
  return resolveThemeMode(mode) === 'dark';
}

export function CompanySettingsScreen({ navigation }: any) {
  const company = useSettingsStore((state) => state.settings.company);
  const profile = useBusinessProfileStore((state) => state.profile);
  const saveBusinessProfile = useBusinessProfileStore((state) => state.saveProfile);
  const saving = useSettingsStore((state) => state.saving);
  const updateCompany = useSettingsStore((state) => state.updateCompany);
  const [draft, setDraft] = useState<CompanySettings>(company);
  const [message, setMessage] = useState('');

  useEffect(() => setDraft(company), [company]);

  const update = (key: keyof CompanySettings, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setMessage('');
  };

  const selectLogo = async () => {
    try {
      const logoUri = await pickAndCacheBusinessLogo();
      if (!logoUri) return;
      update('logoUri', logoUri);
      setMessage('Logo selected. Save to apply it globally.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Logo upload failed.');
    }
  };

  const save = async () => {
    if (!draft.companyName.trim()) {
      setMessage('Company name is required.');
      return;
    }
    if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
      setMessage('Enter a valid email address.');
      return;
    }
    await updateCompany(draft);
    await saveBusinessProfile({
      id: profile?.id,
      businessName: draft.companyName,
      ownerName: draft.ownerName,
      email: draft.email,
      phone1: draft.phoneNumber,
      phone2: profile?.phone2 ?? '',
      logo: draft.logoUri,
      address: draft.address,
      description: profile?.description ?? '',
      businessType: draft.businessType,
      businessCategory: profile?.businessCategory ?? '',
      signature: profile?.signature ?? '',
      cardTheme: profile?.cardTheme ?? 'modern',
    });
    setMessage('Company settings saved.');
  };

  const resetChanges = () => {
    setDraft(company);
    setMessage('Unsaved changes reset.');
  };

  return (
    <SettingsShell navigation={navigation} title="Company Settings">
      <SectionCard title="Company Profile">
        <LogoPreview name={draft.companyName} logoUri={draft.logoUri} />
        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={styles.outlineButton}
            activeOpacity={0.78}
            onPress={selectLogo}
          >
            <Ionicons name="cloud-upload-outline" size={18} color={BLUE} />
            <Text style={styles.outlineButtonText} allowFontScaling={false}>Upload Logo</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.outlineButton} activeOpacity={0.78} onPress={() => update('logoUri', '')}>
            <Ionicons name="trash-outline" size={18} color={RED} />
            <Text style={[styles.outlineButtonText, styles.redText]} allowFontScaling={false}>Remove</Text>
          </TouchableOpacity>
        </View>
        <Field label="Company Name" value={draft.companyName} onChangeText={(value) => update('companyName', value)} />
        <PickerField label="Business Type" value={draft.businessType} options={businessTypes} onSelect={(value) => update('businessType', value)} />
        <Field label="Owner Name" value={draft.ownerName} onChangeText={(value) => update('ownerName', value)} />
        <Field label="Phone Number" value={draft.phoneNumber} onChangeText={(value) => update('phoneNumber', value)} keyboardType="phone-pad" />
        <Field label="Email" value={draft.email} onChangeText={(value) => update('email', value)} keyboardType="email-address" />
        <Field label="Address" value={draft.address} onChangeText={(value) => update('address', value)} multiline />
        <Field label="City" value={draft.city} onChangeText={(value) => update('city', value)} />
        <Field label="Country" value={draft.country} onChangeText={(value) => update('country', value)} />
        <PickerField label="Currency" value={draft.currency} options={currencies} onSelect={(value) => update('currency', value)} />
        <PickerField label="Timezone" value={draft.timezone} options={timezones} onSelect={(value) => update('timezone', value)} />
        <Field label="Tax Number" value={draft.taxNumber} onChangeText={(value) => update('taxNumber', value)} />
        <Field label="Company Logo URI" value={draft.logoUri} onChangeText={(value) => update('logoUri', value)} placeholder="Paste logo path or URL" />
      </SectionCard>
      <StatusMessage message={message} />
      <SaveBar saving={saving} onReset={resetChanges} onSave={save} />
    </SettingsShell>
  );
}

export function AppInvoiceSettingsScreen({ navigation }: any) {
  const settings = useSettingsStore((state) => state.settings);
  const invoice = settings.invoice;
  const company = settings.company;
  const profile = useBusinessProfileStore((state) => state.profile);
  const saving = useSettingsStore((state) => state.saving);
  const updateInvoice = useSettingsStore((state) => state.updateInvoice);
  const [draft, setDraft] = useState<InvoiceSettings>(invoice);
  const [message, setMessage] = useState('');

  useEffect(() => setDraft(invoice), [invoice]);

  const update = (key: keyof InvoiceSettings, value: string | number | boolean) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setMessage('');
  };

  const save = async () => {
    if (!draft.invoicePrefix.trim()) {
      setMessage('Invoice prefix is required.');
      return;
    }
    if (!Number.isFinite(draft.startingInvoiceNumber) || draft.startingInvoiceNumber < 1) {
      setMessage('Starting invoice number must be 1 or more.');
      return;
    }
    await updateInvoice(draft);
    setMessage('Invoice settings saved.');
  };

  return (
    <SettingsShell navigation={navigation} title="Invoice Settings">
      <SectionCard title="Numbering">
        <Field label="Invoice Prefix" value={draft.invoicePrefix} onChangeText={(value) => update('invoicePrefix', value.toUpperCase())} />
        <Field
          label="Starting Invoice Number"
          value={String(draft.startingInvoiceNumber)}
          onChangeText={(value) => update('startingInvoiceNumber', Number(value.replace(/[^0-9]/g, '')) || 1)}
          keyboardType="number-pad"
        />
        <PickerField label="Default Payment Terms" value={draft.defaultPaymentTerms} options={paymentTerms} onSelect={(value) => update('defaultPaymentTerms', value)} />
        <PickerField label="Invoice Paper Size" value={draft.paperSize} options={paperSizes} onSelect={(value) => update('paperSize', value as PaperSize)} />
      </SectionCard>

      <SectionCard title="Print Layout">
        <ToggleRow label="Show Logo On Invoice" value={draft.showLogoOnInvoice} onValueChange={(value) => update('showLogoOnInvoice', value)} />
        <ToggleRow label="Show Signature" value={draft.showSignature} onValueChange={(value) => update('showSignature', value)} />
        <ToggleRow label="Show Tax Breakdown" value={draft.showTaxBreakdown} onValueChange={(value) => update('showTaxBreakdown', value)} />
        <ToggleRow label="Auto Print" value={draft.autoPrint} onValueChange={(value) => update('autoPrint', value)} />
        <Field label="Invoice Footer Note" value={draft.footerNote} onChangeText={(value) => update('footerNote', value)} multiline />
        <Field label="Terms & Conditions" value={draft.termsAndConditions} onChangeText={(value) => update('termsAndConditions', value)} multiline />
      </SectionCard>

      <SectionCard title="Live Invoice Preview">
        <InvoicePreviewCard
          companyName={profile?.businessName || company.companyName}
          logoUri={profile?.logo || company.logoUri}
          invoice={draft}
          invoiceNo={`${draft.invoicePrefix}${String(draft.startingInvoiceNumber).padStart(3, '0')}`}
        />
      </SectionCard>

      <StatusMessage message={message} />
      <SaveBar saving={saving} onReset={() => setDraft(invoice)} onSave={save} />
    </SettingsShell>
  );
}

export function TaxSettingsScreen({ navigation }: any) {
  const tax = useSettingsStore((state) => state.settings.tax);
  const updateTaxEnabled = useSettingsStore((state) => state.updateTaxEnabled);
  const addTax = useSettingsStore((state) => state.addTax);
  const updateTax = useSettingsStore((state) => state.updateTax);
  const deleteTax = useSettingsStore((state) => state.deleteTax);
  const setDefaultTax = useSettingsStore((state) => state.setDefaultTax);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [percentage, setPercentage] = useState('');
  const [mode, setMode] = useState<TaxMode>('exclusive');
  const [message, setMessage] = useState('');

  const startEdit = (id: string) => {
    const item = tax.taxes.find((row) => row.id === id);
    if (!item) return;
    setEditingId(item.id);
    setName(item.name);
    setPercentage(String(item.percentage));
    setMode(item.mode);
    setMessage('');
  };

  const clearForm = () => {
    setEditingId(null);
    setName('');
    setPercentage('');
    setMode('exclusive');
  };

  const submit = async () => {
    const pct = Number(percentage);
    if (!name.trim()) {
      setMessage('Tax name is required.');
      return;
    }
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      setMessage('Tax percentage must be between 0 and 100.');
      return;
    }
    const ok = editingId
      ? await updateTax(editingId, { name: name.trim(), percentage: pct, mode })
      : await addTax({ name: name.trim(), percentage: pct, mode });
    if (ok) {
      setMessage(editingId ? 'Tax updated.' : 'Tax added.');
      clearForm();
    } else {
      setMessage('Could not save tax. Check the values.');
    }
  };

  return (
    <SettingsShell navigation={navigation} title="Tax Settings">
      <SectionCard title="Tax Control">
        <ToggleRow label="Enable Tax" value={tax.enabled} onValueChange={updateTaxEnabled} />
        <Text style={styles.helpText} allowFontScaling={false}>Default tax is applied automatically in sale invoices when tax is enabled.</Text>
      </SectionCard>

      <SectionCard title={editingId ? 'Edit Tax' : 'Add Multiple Taxes'}>
        <Field label="Tax Name" value={name} onChangeText={setName} placeholder="VAT, GST, Service Tax" />
        <Field label="Tax Percentage" value={percentage} onChangeText={setPercentage} keyboardType="decimal-pad" placeholder="0.00" />
        <SegmentedControl
          options={[
            { label: 'Exclusive', value: 'exclusive' },
            { label: 'Inclusive', value: 'inclusive' },
          ]}
          value={mode}
          onChange={(value) => setMode(value as TaxMode)}
        />
        <View style={styles.buttonRow}>
          <TouchableOpacity style={styles.primaryButton} activeOpacity={0.78} onPress={submit}>
            <Text style={styles.primaryButtonText} allowFontScaling={false}>{editingId ? 'Update Tax' : 'Add Tax'}</Text>
          </TouchableOpacity>
          {editingId ? (
            <TouchableOpacity style={styles.outlineButton} activeOpacity={0.78} onPress={clearForm}>
              <Text style={styles.outlineButtonText} allowFontScaling={false}>Cancel</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </SectionCard>

      <SectionCard title="Taxes">
        {tax.taxes.map((item) => (
          <View key={item.id} style={styles.taxCard}>
            <TouchableOpacity style={styles.taxMain} activeOpacity={0.78} onPress={() => setDefaultTax(item.id)}>
              <Ionicons name={tax.defaultTaxId === item.id ? 'radio-button-on' : 'radio-button-off'} size={24} color={tax.defaultTaxId === item.id ? BLUE : '#9AA1AD'} />
              <View style={styles.taxTextWrap}>
                <Text style={styles.taxName} allowFontScaling={false}>{item.name}</Text>
                <Text style={styles.taxMeta} allowFontScaling={false}>{item.percentage}% - {item.mode}</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconButton} activeOpacity={0.78} onPress={() => startEdit(item.id)}>
              <Ionicons name="create-outline" size={20} color={BLUE} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconButton}
              activeOpacity={0.78}
              onPress={() => Alert.alert('Delete tax?', `${item.name} will be removed.`, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: () => deleteTax(item.id) },
              ])}
            >
              <Ionicons name="trash-outline" size={20} color={RED} />
            </TouchableOpacity>
          </View>
        ))}
      </SectionCard>
      <StatusMessage message={message} />
    </SettingsShell>
  );
}

export function UserRolesScreen({ navigation }: any) {
  const userRoles = useSettingsStore((state) => state.settings.userRoles);
  const updateRolePermission = useSettingsStore((state) => state.updateRolePermission);
  const addRole = useSettingsStore((state) => state.addRole);
  const addTeamUser = useSettingsStore((state) => state.addTeamUser);
  const assignUserRole = useSettingsStore((state) => state.assignUserRole);
  const updateTeamUserStatus = useSettingsStore((state) => state.updateTeamUserStatus);
  const resetTeamUserPin = useSettingsStore((state) => state.resetTeamUserPin);
  const [selectedRoleId, setSelectedRoleId] = useState(userRoles.roles[0]?.id ?? '');
  const [newRoleName, setNewRoleName] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [memberPin, setMemberPin] = useState('');
  const [memberRoleId, setMemberRoleId] = useState('employee');
  const [resetUserId, setResetUserId] = useState('');
  const [resetPin, setResetPin] = useState('');
  const [message, setMessage] = useState('');
  const selectedRole = userRoles.roles.find((role) => role.id === selectedRoleId) || userRoles.roles[0];

  useEffect(() => {
    if (!userRoles.roles.some((role) => role.id === selectedRoleId)) {
      setSelectedRoleId(userRoles.roles[0]?.id ?? '');
    }
  }, [selectedRoleId, userRoles.roles]);

  const createRole = async () => {
    const ok = await addRole(newRoleName);
    setMessage(ok ? 'Custom role created.' : 'Enter a unique role name.');
    if (ok) setNewRoleName('');
  };

  const roleOptions: SelectOption[] = userRoles.roles.map((role) => ({ label: role.name, value: role.id }));
  const memberRoleName = userRoles.roles.find((role) => role.id === memberRoleId)?.name ?? 'Employee';

  const createMember = async () => {
    const ok = await addTeamUser({
      name: memberName,
      phone: memberPhone,
      pin: memberPin,
      roleId: memberRoleId,
    });
    if (ok) {
      setMemberName('');
      setMemberPhone('');
      setMemberPin('');
      setMemberRoleId('employee');
      setMessage('Team member added. They can login with phone and PIN on this device.');
    } else {
      setMessage('Could not add team member. Check name, unique phone, and 6-digit PIN.');
    }
  };

  const updateMemberRole = async (userId: string, roleId: string) => {
    try {
      await assignUserRole(userId, roleId);
      setMessage('Team member role updated.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update role.');
    }
  };

  const toggleMemberStatus = async (userId: string, status: 'active' | 'inactive') => {
    const nextStatus = status === 'active' ? 'inactive' : 'active';
    const ok = await updateTeamUserStatus(userId, nextStatus);
    setMessage(ok ? `Team member ${nextStatus === 'active' ? 'reactivated' : 'deactivated'}.` : 'Could not update status. At least one Owner must remain active.');
  };

  const submitResetPin = async () => {
    if (!resetUserId) {
      setMessage('Select a team member first.');
      return;
    }
    const ok = await resetTeamUserPin(resetUserId, resetPin);
    if (ok) {
      setResetUserId('');
      setResetPin('');
      setMessage('PIN reset successfully.');
    } else {
      setMessage('Could not reset PIN. Use a 6-digit PIN.');
    }
  };

  return (
    <SettingsShell navigation={navigation} title="User Roles">
      <SectionCard title="Add Team Member">
        <Field label="Name" value={memberName} onChangeText={setMemberName} placeholder="Employee name" />
        <Field label="Phone" value={memberPhone} onChangeText={setMemberPhone} placeholder="Login phone number" keyboardType="phone-pad" />
        <Field label="Temporary PIN" value={memberPin} onChangeText={(value) => setMemberPin(value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit PIN" keyboardType="number-pad" secureTextEntry />
        <PickerField label="Role" value={memberRoleName} options={roleOptions} onSelect={setMemberRoleId} />
        <TouchableOpacity style={styles.primaryButton} activeOpacity={0.78} onPress={createMember}>
          <Ionicons name="person-add-outline" size={18} color={COLORS.white} />
          <Text style={styles.primaryButtonText} allowFontScaling={false}>Add Member</Text>
        </TouchableOpacity>
      </SectionCard>

      <SectionCard title="Team Members">
        {userRoles.users.length ? userRoles.users.map((user) => (
          <View key={user.id} style={styles.teamMemberCard}>
            <View style={styles.teamMemberTop}>
              <View style={styles.userMain}>
                <Ionicons name={user.id === userRoles.activeUserId ? 'person-circle' : 'person-circle-outline'} size={28} color={user.id === userRoles.activeUserId ? BLUE : '#9AA1AD'} />
                <View style={styles.taxTextWrap}>
                  <Text style={styles.taxName} allowFontScaling={false}>{user.name}</Text>
                  <Text style={styles.taxMeta} allowFontScaling={false}>{user.phone}{user.email ? ` · ${user.email}` : ''}</Text>
                </View>
                <View style={[styles.statusPill, user.status === 'inactive' && styles.statusPillInactive]}>
                  <Text style={[styles.statusPillText, user.status === 'inactive' && styles.statusPillTextInactive]} allowFontScaling={false}>
                    {user.status}
                  </Text>
                </View>
              </View>
            <PickerField
              compact
              label=""
              value={userRoles.roles.find((role) => role.id === user.roleId)?.name ?? 'Role'}
              options={roleOptions}
              onSelect={(value) => updateMemberRole(user.id, value)}
            />
          </View>
            <View style={styles.teamActionRow}>
              <TouchableOpacity style={styles.smallActionButton} activeOpacity={0.78} onPress={() => setResetUserId(user.id)}>
                <Text style={styles.smallActionText} allowFontScaling={false}>Reset PIN</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.smallActionButton, user.status === 'active' ? styles.smallActionDanger : styles.smallActionSuccess]}
                activeOpacity={0.78}
                onPress={() => toggleMemberStatus(user.id, user.status)}
              >
                <Text style={[styles.smallActionText, user.status === 'active' ? styles.smallActionDangerText : styles.smallActionSuccessText]} allowFontScaling={false}>
                  {user.status === 'active' ? 'Deactivate' : 'Reactivate'}
                </Text>
              </TouchableOpacity>
            </View>
            {resetUserId === user.id ? (
              <View style={styles.resetPinBox}>
                <Field label="New PIN" value={resetPin} onChangeText={(value) => setResetPin(value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit PIN" keyboardType="number-pad" secureTextEntry />
                <View style={styles.buttonRow}>
                  <TouchableOpacity style={styles.primaryButton} activeOpacity={0.78} onPress={submitResetPin}>
                    <Text style={styles.primaryButtonText} allowFontScaling={false}>Save PIN</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.outlineButton} activeOpacity={0.78} onPress={() => { setResetUserId(''); setResetPin(''); }}>
                    <Text style={styles.outlineButtonText} allowFontScaling={false}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}
          </View>
        )) : <EmptyPanel text="No local team users found. Add a member to start same-device team login." />}
      </SectionCard>

      <SectionCard title="Roles">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.roleChips}>
          {userRoles.roles.map((role) => (
            <TouchableOpacity
              key={role.id}
              style={[styles.roleChip, selectedRoleId === role.id && styles.roleChipActive]}
              activeOpacity={0.78}
              onPress={() => setSelectedRoleId(role.id)}
            >
              <Text style={[styles.roleChipText, selectedRoleId === role.id && styles.roleChipTextActive]} allowFontScaling={false}>{role.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <Field label="Create Custom Role" value={newRoleName} onChangeText={setNewRoleName} placeholder="Role name" />
        <TouchableOpacity style={styles.primaryButton} activeOpacity={0.78} onPress={createRole}>
          <Text style={styles.primaryButtonText} allowFontScaling={false}>Create Role</Text>
        </TouchableOpacity>
      </SectionCard>

      <SectionCard title={`${selectedRole?.name ?? 'Role'} Permissions`}>
        {settingsPermissionKeys.map((permission) => (
          <ToggleRow
            key={permission}
            label={permissionLabels[permission]}
            value={!!selectedRole?.permissions[permission]}
            onValueChange={(value) => selectedRole && updateRolePermission(selectedRole.id, permission, value)}
          />
        ))}
        <Text style={styles.helpText} allowFontScaling={false}>Permissions are checked from the drawer before opening restricted modules.</Text>
      </SectionCard>
      <StatusMessage message={message} />
    </SettingsShell>
  );
}

export function PrinterSetupScreen({ navigation }: any) {
  const printer = useSettingsStore((state) => state.settings.printer);
  const scanPrinters = useSettingsStore((state) => state.scanPrinters);
  const connectPrinter = useSettingsStore((state) => state.connectPrinter);
  const disconnectPrinter = useSettingsStore((state) => state.disconnectPrinter);
  const updatePrinterSettings = useSettingsStore((state) => state.updatePrinterSettings);
  const [type, setType] = useState<PrinterType>('Bluetooth');
  const visiblePrinters = printer.printers.filter((item) => item.type === type);

  return (
    <SettingsShell navigation={navigation} title="Printer Setup">
      <SectionCard title="Printer Type">
        <SegmentedControl
          options={printerTypes.map((item) => ({ label: item, value: item }))}
          value={type}
          onChange={(value) => setType(value as PrinterType)}
        />
        <TouchableOpacity style={styles.primaryButton} activeOpacity={0.78} onPress={() => scanPrinters(type)}>
          <Ionicons name="search-outline" size={18} color={COLORS.white} />
          <Text style={styles.primaryButtonText} allowFontScaling={false}>Scan Available Printers</Text>
        </TouchableOpacity>
        {printer.lastScanAt ? <Text style={styles.helpText} allowFontScaling={false}>Last scan: {new Date(printer.lastScanAt).toLocaleString()}</Text> : null}
      </SectionCard>

      <SectionCard title="Available Printers">
        {visiblePrinters.length ? (
          visiblePrinters.map((item) => (
            <View key={item.id} style={styles.printerCard}>
              <View style={styles.printerIcon}>
                <Ionicons name={item.type === 'Network' ? 'wifi-outline' : item.type === 'USB' ? 'git-network-outline' : 'bluetooth-outline'} size={22} color={BLUE} />
              </View>
              <View style={styles.taxTextWrap}>
                <Text style={styles.taxName} allowFontScaling={false}>{item.name}</Text>
                <Text style={styles.taxMeta} allowFontScaling={false}>{item.address}</Text>
              </View>
              <TouchableOpacity
                style={[styles.smallPill, item.connected && styles.smallPillDanger]}
                activeOpacity={0.78}
                onPress={() => (item.connected ? disconnectPrinter(item.id) : connectPrinter(item.id))}
              >
                <Text style={[styles.smallPillText, item.connected && styles.smallPillTextDanger]} allowFontScaling={false}>
                  {item.connected ? 'Disconnect' : 'Connect'}
                </Text>
              </TouchableOpacity>
            </View>
          ))
        ) : (
          <EmptyPanel text="No printers found. Scan to discover printers." />
        )}
      </SectionCard>

      <SectionCard title="Print Preferences">
        <PickerField label="Receipt Paper Size" value={printer.receiptPaperSize} options={paperSizes} onSelect={(value) => updatePrinterSettings({ receiptPaperSize: value as PaperSize })} />
        <ToggleRow label="Thermal Printer Support" value={printer.thermalPrinterSupport} onValueChange={(value) => updatePrinterSettings({ thermalPrinterSupport: value })} />
        <TouchableOpacity
          style={styles.outlineButtonFull}
          activeOpacity={0.78}
          onPress={() => Alert.alert('Test Print', printer.selectedPrinterId ? 'Test print sent to connected printer.' : 'Connect a printer first.')}
        >
          <Ionicons name="print-outline" size={18} color={BLUE} />
          <Text style={styles.outlineButtonText} allowFontScaling={false}>Test Print</Text>
        </TouchableOpacity>
      </SectionCard>

      <SectionCard title="Invoice Print Preview">
        <View style={styles.receiptPreview}>
          <Text style={styles.receiptTitle} allowFontScaling={false}>INVOICE RECEIPT</Text>
          <View style={styles.receiptLine} />
          <Text style={styles.receiptText} allowFontScaling={false}>Receipt paper: {printer.receiptPaperSize}</Text>
          <Text style={styles.receiptText} allowFontScaling={false}>Thermal: {printer.thermalPrinterSupport ? 'Enabled' : 'Disabled'}</Text>
          <Text style={styles.receiptText} allowFontScaling={false}>Printer: {printer.printers.find((item) => item.id === printer.selectedPrinterId)?.name ?? 'Not connected'}</Text>
        </View>
      </SectionCard>
    </SettingsShell>
  );
}

export function ThemeSettingsScreen({ navigation }: any) {
  const theme = useSettingsStore((state) => state.settings.theme);
  const updateTheme = useSettingsStore((state) => state.updateTheme);
  const effectiveMode = resolveThemeMode(theme.mode);

  return (
    <SettingsShell navigation={navigation} title="Theme Settings">
      <SectionCard title="Appearance">
        <View style={[styles.modeNotice, effectiveMode === 'dark' && styles.modeNoticeDark]}>
          <Ionicons name={effectiveMode === 'dark' ? 'moon-outline' : 'sunny-outline'} size={18} color={effectiveMode === 'dark' ? '#F9D66B' : BLUE} />
          <Text style={[styles.modeNoticeText, effectiveMode === 'dark' && styles.modeNoticeTextDark]} allowFontScaling={false}>
            Active theme: {effectiveMode === 'dark' ? 'Dark' : 'Light'}
          </Text>
        </View>
        <SegmentedControl
          options={themeModes.map((mode) => ({ label: `${mode.charAt(0).toUpperCase()}${mode.slice(1)} Mode`, value: mode }))}
          value={theme.mode}
          onChange={(value) => updateTheme({ mode: value as ThemeMode })}
        />
        <PickerField label="Font Size" value={theme.fontSize} options={['Small', 'Medium', 'Large']} onSelect={(value) => updateTheme({ fontSize: value as ThemeSettingsScreenFont })} />
        <ToggleRow label="Compact Mode" value={theme.compactMode} onValueChange={(value) => updateTheme({ compactMode: value })} />
      </SectionCard>
      <SectionCard title="Primary Color">
        <SwatchRow value={theme.primaryColor} colors={primaryColors} onSelect={(color) => updateTheme({ primaryColor: color })} />
      </SectionCard>
      <SectionCard title="Accent Color">
        <SwatchRow value={theme.accentColor} colors={accentColors} onSelect={(color) => updateTheme({ accentColor: color })} />
      </SectionCard>
      <SectionCard title="Preview">
        <View style={[styles.themePreview, { backgroundColor: theme.primaryColor }]}>
          <Text style={styles.themePreviewTitle} allowFontScaling={false}>Hisabi</Text>
          <View style={[styles.themePreviewButton, { backgroundColor: theme.accentColor }]}>
            <Text style={styles.themePreviewButtonText} allowFontScaling={false}>Save Invoice</Text>
          </View>
        </View>
      </SectionCard>
    </SettingsShell>
  );
}

type ThemeSettingsScreenFont = 'Small' | 'Medium' | 'Large';

export function LanguageSettingsScreen({ navigation }: any) {
  const language = useSettingsStore((state) => state.settings.language);
  const setLanguage = useSettingsStore((state) => state.setLanguage);
  const languages: { code: AppLanguage; label: string; nativeName: string; rtl?: boolean }[] = [
    { code: 'en', label: 'English', nativeName: 'English' },
    { code: 'bn', label: 'Bangla', nativeName: 'বাংলা' },
    { code: 'hi', label: 'Hindi', nativeName: 'हिन्दी' },
    { code: 'ar', label: 'Arabic', nativeName: 'العربية', rtl: true },
  ];

  return (
    <SettingsShell navigation={navigation} title="Language">
      <SectionCard title="App Language">
        {languages.map((item) => (
          <TouchableOpacity key={item.code} style={styles.languageRow} activeOpacity={0.78} onPress={() => setLanguage(item.code)}>
            <View style={styles.languageIcon}>
              <Text style={styles.languageIconText} allowFontScaling={false}>{item.code.toUpperCase()}</Text>
            </View>
            <View style={styles.taxTextWrap}>
              <Text style={styles.taxName} allowFontScaling={false}>{item.label}</Text>
              <Text style={styles.taxMeta} allowFontScaling={false}>{item.nativeName}{item.rtl ? ' · RTL' : ''}</Text>
            </View>
            <Ionicons name={language === item.code ? 'radio-button-on' : 'radio-button-off'} size={26} color={language === item.code ? BLUE : '#9AA1AD'} />
          </TouchableOpacity>
        ))}
      </SectionCard>
      <SectionCard title="Language Behavior">
        <Text style={styles.helpText} allowFontScaling={false}>Language changes apply instantly and are saved permanently. Arabic enables RTL direction for supported screens.</Text>
      </SectionCard>
    </SettingsShell>
  );
}

function SettingsShell({ navigation, title, children }: { navigation: any; title: string; children: React.ReactNode }) {
  const isDark = useSettingsDarkMode();
  return (
    <SafeAreaView style={[styles.safeArea, isDark && styles.safeAreaDark]}>
      <View style={[styles.header, isDark && styles.headerDark]}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color={isDark ? '#E5E7EB' : '#3C4655'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isDark && styles.headerTitleDark]} numberOfLines={1} allowFontScaling={false}>{title}</Text>
      </View>
      <ScrollView style={[styles.screen, isDark && styles.screenDark]} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  const isDark = useSettingsDarkMode();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, isDark && styles.sectionTitleDark]} allowFontScaling={false}>{title}</Text>
      <View style={[styles.card, isDark && styles.cardDark]}>{children}</View>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
  secureTextEntry,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'email-address' | 'phone-pad' | 'number-pad' | 'decimal-pad';
  multiline?: boolean;
  secureTextEntry?: boolean;
}) {
  const isDark = useSettingsDarkMode();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, isDark && styles.fieldLabelDark]} allowFontScaling={false}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.inputMultiline, isDark && styles.inputDark]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={isDark ? '#64748B' : '#9AA1AD'}
        keyboardType={keyboardType}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        textAlignVertical={multiline ? 'top' : 'center'}
        allowFontScaling={false}
      />
    </View>
  );
}

function ToggleRow({ label, value, onValueChange }: { label: string; value: boolean; onValueChange: (value: boolean) => void }) {
  const isDark = useSettingsDarkMode();
  return (
    <View style={[styles.toggleRow, isDark && styles.toggleRowDark]}>
      <Text style={[styles.toggleLabel, isDark && styles.toggleLabelDark]} allowFontScaling={false}>{label}</Text>
      <Switch value={value} onValueChange={onValueChange} trackColor={{ false: '#D8DDE4', true: '#BFE2FF' }} thumbColor={value ? BLUE : '#F4F6F8'} />
    </View>
  );
}

function PickerField({
  label,
  value,
  options,
  onSelect,
  compact,
}: {
  label: string;
  value: string;
  options: string[] | SelectOption[];
  onSelect: (value: string) => void;
  compact?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const isDark = useSettingsDarkMode();
  const normalized = options.map((option) => (typeof option === 'string' ? { label: option, value: option } : option));

  return (
    <>
      <TouchableOpacity style={[compact ? styles.compactPicker : styles.pickerField]} activeOpacity={0.78} onPress={() => setVisible(true)}>
        {label ? <Text style={[styles.fieldLabel, isDark && styles.fieldLabelDark]} allowFontScaling={false}>{label}</Text> : null}
        <View style={[styles.pickerBox, isDark && styles.pickerBoxDark]}>
          <Text style={[styles.pickerText, isDark && styles.pickerTextDark]} numberOfLines={1} allowFontScaling={false}>{value || 'Select'}</Text>
          <Ionicons name="chevron-down" size={19} color={isDark ? '#CBD5E1' : '#687080'} />
        </View>
      </TouchableOpacity>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={[styles.optionSheet, isDark && styles.optionSheetDark]}>
              <Text style={[styles.sheetTitle, isDark && styles.sheetTitleDark]} allowFontScaling={false}>{label || 'Select Option'}</Text>
              {normalized.map((option) => (
                <TouchableOpacity
                  key={option.value}
                  style={[styles.optionRow, isDark && styles.optionRowDark]}
                  activeOpacity={0.78}
                  onPress={() => {
                    onSelect(option.value);
                    setVisible(false);
                  }}
                >
                  <Text style={[styles.optionLabel, isDark && styles.optionLabelDark]} allowFontScaling={false}>{option.label}</Text>
                  <Ionicons name={value === option.value || value === option.label ? 'radio-button-on' : 'radio-button-off'} size={25} color={value === option.value || value === option.label ? BLUE : '#9AA1AD'} />
                </TouchableOpacity>
              ))}
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

function SegmentedControl({ options, value, onChange }: { options: SelectOption[]; value: string; onChange: (value: string) => void }) {
  const isDark = useSettingsDarkMode();
  return (
    <View style={[styles.segment, isDark && styles.segmentDark]}>
      {options.map((option) => {
        const active = value === option.value;
        return (
          <TouchableOpacity key={option.value} style={[styles.segmentButton, active && styles.segmentActive]} activeOpacity={0.78} onPress={() => onChange(option.value)}>
            <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1} allowFontScaling={false}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function SaveBar({ saving, onReset, onSave }: { saving: boolean; onReset: () => void; onSave: () => void }) {
  const isDark = useSettingsDarkMode();
  return (
    <View style={styles.saveBar}>
      <TouchableOpacity style={[styles.resetButton, isDark && styles.resetButtonDark]} activeOpacity={0.78} onPress={onReset}>
        <Text style={[styles.resetButtonText, isDark && styles.resetButtonTextDark]} allowFontScaling={false}>Reset Changes</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.saveButton} activeOpacity={0.78} onPress={onSave}>
        <Text style={styles.saveButtonText} allowFontScaling={false}>{saving ? 'Saving...' : 'Save'}</Text>
      </TouchableOpacity>
    </View>
  );
}

function LogoPreview({ name, logoUri }: { name: string; logoUri: string }) {
  const initials = name.trim().slice(0, 2).toUpperCase() || 'HG';
  return (
    <View style={styles.logoPreviewRow}>
      <View style={styles.logoBox}>
        {isImageUri(logoUri) ? (
          <Image source={{ uri: logoUri }} style={styles.logoPreviewImage} resizeMode="cover" />
        ) : (
          <Text style={styles.logoText} allowFontScaling={false}>{initials}</Text>
        )}
      </View>
      <View style={styles.taxTextWrap}>
        <Text style={styles.taxName} allowFontScaling={false}>Live logo preview</Text>
        <Text style={styles.taxMeta} numberOfLines={1} allowFontScaling={false}>{logoUri || 'No logo selected'}</Text>
      </View>
    </View>
  );
}

function InvoicePreviewCard({ companyName, logoUri, invoice, invoiceNo }: { companyName: string; logoUri: string; invoice: InvoiceSettings; invoiceNo: string }) {
  const initials = companyName.trim().slice(0, 2).toUpperCase() || 'HG';
  return (
    <View style={styles.invoicePreview}>
      <View style={styles.invoicePreviewTop}>
        {invoice.showLogoOnInvoice ? (
          <View style={styles.previewLogo}>
            {isImageUri(logoUri) ? (
              <Image source={{ uri: logoUri }} style={styles.previewLogoImage} resizeMode="cover" />
            ) : (
              <Text style={styles.previewLogoText} allowFontScaling={false}>{initials}</Text>
            )}
          </View>
        ) : null}
        <View style={styles.taxTextWrap}>
          <Text style={styles.previewCompany} allowFontScaling={false}>{companyName}</Text>
          <Text style={styles.taxMeta} allowFontScaling={false}>Invoice #{invoiceNo}</Text>
        </View>
      </View>
      <View style={styles.receiptLine} />
      <Text style={styles.receiptText} allowFontScaling={false}>Payment terms: {invoice.defaultPaymentTerms}</Text>
      <Text style={styles.receiptText} allowFontScaling={false}>Paper size: {invoice.paperSize}</Text>
      {invoice.showTaxBreakdown ? <Text style={styles.receiptText} allowFontScaling={false}>Tax breakdown: visible</Text> : null}
      {invoice.showSignature ? <Text style={styles.signatureText} allowFontScaling={false}>Authorized Signature</Text> : null}
      <Text style={styles.footerPreview} allowFontScaling={false}>{invoice.footerNote}</Text>
    </View>
  );
}

function isImageUri(value: string) {
  return /^(file|content|asset|https?|data):/i.test(value.trim());
}

function SwatchRow({ value, colors, onSelect }: { value: string; colors: string[]; onSelect: (color: string) => void }) {
  return (
    <View style={styles.swatchRow}>
      {colors.map((color) => (
        <TouchableOpacity
          key={color}
          style={[styles.swatch, { backgroundColor: color }, value === color && styles.swatchActive]}
          activeOpacity={0.78}
          onPress={() => onSelect(color)}
        >
          {value === color ? <Ionicons name="checkmark" size={18} color={COLORS.white} /> : null}
        </TouchableOpacity>
      ))}
    </View>
  );
}

function StatusMessage({ message }: { message: string }) {
  if (!message) return null;
  return <Text style={styles.statusMessage} allowFontScaling={false}>{message}</Text>;
}

function EmptyPanel({ text }: { text: string }) {
  return (
    <View style={styles.emptyPanel}>
      <Text style={styles.emptyText} allowFontScaling={false}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  safeAreaDark: { backgroundColor: '#0B1220' },
  header: {
    height: 68,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EDF3',
  },
  headerDark: { backgroundColor: '#0F172A', borderBottomColor: '#1F2937' },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#273342', fontSize: 20, fontWeight: '900', marginLeft: 4 },
  headerTitleDark: { color: '#F8FAFC' },
  screen: { flex: 1, backgroundColor: SCREEN_BLUE },
  screenDark: { backgroundColor: '#0B1220' },
  content: { padding: 16, paddingBottom: 30 },
  section: { marginBottom: 14 },
  sectionTitle: { color: '#244C5B', fontSize: 14, fontWeight: '900', marginBottom: 8, paddingHorizontal: 2 },
  sectionTitleDark: { color: '#CBD5E1' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  cardDark: { backgroundColor: '#111827', borderWidth: 1, borderColor: '#1F2937', shadowOpacity: 0 },
  field: { marginBottom: 12 },
  fieldLabel: { color: '#087EA3', fontSize: 12, fontWeight: '900', marginBottom: 6 },
  fieldLabelDark: { color: '#7DD3FC' },
  input: {
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DDE2E8',
    backgroundColor: COLORS.white,
    color: '#273342',
    fontSize: 14,
    fontWeight: '800',
    paddingHorizontal: 12,
  },
  inputDark: { backgroundColor: '#0F172A', borderColor: '#334155', color: '#F8FAFC' },
  inputMultiline: { minHeight: 86, paddingTop: 12 },
  pickerField: { marginBottom: 12 },
  compactPicker: { width: 136 },
  pickerBox: {
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DDE2E8',
    backgroundColor: COLORS.white,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pickerBoxDark: { backgroundColor: '#0F172A', borderColor: '#334155' },
  pickerText: { flex: 1, color: '#273342', fontSize: 14, fontWeight: '800' },
  pickerTextDark: { color: '#F8FAFC' },
  toggleRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F5',
  },
  toggleRowDark: { borderBottomColor: '#1F2937' },
  toggleLabel: { flex: 1, color: '#273342', fontSize: 14, fontWeight: '800', paddingRight: 12 },
  toggleLabelDark: { color: '#E5E7EB' },
  buttonRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  outlineButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CFE4F2',
    backgroundColor: '#F8FCFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  outlineButtonFull: {
    minHeight: 46,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CFE4F2',
    backgroundColor: '#F8FCFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  outlineButtonText: { color: BLUE, fontSize: 13, fontWeight: '900' },
  primaryButton: {
    minHeight: 46,
    borderRadius: 8,
    backgroundColor: BLUE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  primaryButtonText: { color: COLORS.white, fontSize: 14, fontWeight: '900' },
  redText: { color: RED },
  greenText: { color: GREEN },
  saveBar: { flexDirection: 'row', gap: 12, marginTop: 4 },
  resetButton: { flex: 1, height: 48, borderRadius: 8, borderWidth: 1, borderColor: '#DDE2E8', backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  resetButtonDark: { backgroundColor: '#0F172A', borderColor: '#334155' },
  saveButton: { flex: 1, height: 48, borderRadius: 8, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  resetButtonText: { color: '#687080', fontSize: 14, fontWeight: '900' },
  resetButtonTextDark: { color: '#CBD5E1' },
  saveButtonText: { color: COLORS.white, fontSize: 14, fontWeight: '900' },
  statusMessage: { color: '#244C5B', fontSize: 13, fontWeight: '900', marginBottom: 12, paddingHorizontal: 4 },
  helpText: { color: '#6B7280', fontSize: 12, fontWeight: '800', lineHeight: 18, marginTop: 8 },
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)', justifyContent: 'flex-end' },
  optionSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 26 },
  optionSheetDark: { backgroundColor: '#111827' },
  sheetTitle: { color: '#273342', fontSize: 18, fontWeight: '900', marginBottom: 10 },
  sheetTitleDark: { color: '#F8FAFC' },
  optionRow: { minHeight: 54, borderBottomWidth: 1, borderBottomColor: '#EEF0F4', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  optionRowDark: { borderBottomColor: '#1F2937' },
  optionLabel: { flex: 1, color: '#424B59', fontSize: 14, fontWeight: '800' },
  optionLabelDark: { color: '#E5E7EB' },
  logoPreviewRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  logoBox: { width: 68, height: 68, borderRadius: 12, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginRight: 12, overflow: 'hidden' },
  logoPreviewImage: { width: 68, height: 68 },
  logoText: { color: BLUE, fontSize: 14, fontWeight: '900' },
  taxTextWrap: { flex: 1, minWidth: 0 },
  taxCard: { minHeight: 64, borderRadius: 9, backgroundColor: '#F8FAFC', marginBottom: 10, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center' },
  taxMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  taxName: { color: '#273342', fontSize: 14, fontWeight: '900' },
  taxMeta: { color: '#7D8592', fontSize: 12, fontWeight: '800', marginTop: 4 },
  iconButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  segment: { minHeight: 44, borderRadius: 9, borderWidth: 1, borderColor: BLUE, backgroundColor: COLORS.white, flexDirection: 'row', overflow: 'hidden', marginBottom: 12 },
  segmentDark: { backgroundColor: '#0F172A' },
  segmentButton: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segmentActive: { backgroundColor: BLUE },
  segmentText: { color: BLUE, fontSize: 12, fontWeight: '900' },
  segmentTextActive: { color: COLORS.white },
  modeNotice: { minHeight: 42, borderRadius: 12, backgroundColor: '#F2FAFF', borderWidth: 1, borderColor: '#D6ECF8', paddingHorizontal: 12, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  modeNoticeDark: { backgroundColor: '#111827', borderColor: '#334155' },
  modeNoticeText: { color: '#244C5B', fontSize: 12, fontWeight: '900' },
  modeNoticeTextDark: { color: '#E5E7EB' },
  userRow: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: '#EEF2F5' },
  userMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  teamMemberCard: { borderBottomWidth: 1, borderBottomColor: '#EEF2F5', paddingVertical: 12 },
  teamMemberTop: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10 },
  teamActionRow: { flexDirection: 'row', gap: 10, marginTop: 10, paddingLeft: 38 },
  statusPill: { borderRadius: 12, backgroundColor: '#EAF7F0', paddingHorizontal: 8, paddingVertical: 4 },
  statusPillInactive: { backgroundColor: '#FFF1F3' },
  statusPillText: { color: GREEN, fontSize: 10, fontWeight: '900', textTransform: 'uppercase' },
  statusPillTextInactive: { color: RED },
  smallActionButton: { minHeight: 34, borderRadius: 8, backgroundColor: '#EAF6FF', paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  smallActionDanger: { backgroundColor: '#FFF1F3' },
  smallActionSuccess: { backgroundColor: '#EAF7F0' },
  smallActionText: { color: BLUE, fontSize: 11, fontWeight: '900' },
  smallActionDangerText: { color: RED },
  smallActionSuccessText: { color: GREEN },
  resetPinBox: { marginTop: 12, paddingLeft: 38 },
  roleChips: { gap: 10, paddingBottom: 12 },
  roleChip: { height: 38, borderRadius: 19, paddingHorizontal: 16, backgroundColor: '#F2F3F5', alignItems: 'center', justifyContent: 'center' },
  roleChipActive: { backgroundColor: BLUE },
  roleChipText: { color: '#687080', fontSize: 13, fontWeight: '900' },
  roleChipTextActive: { color: COLORS.white },
  printerCard: { minHeight: 70, borderRadius: 10, backgroundColor: '#F8FAFC', padding: 10, flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  printerIcon: { width: 42, height: 42, borderRadius: 10, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  smallPill: { height: 34, borderRadius: 17, backgroundColor: '#EAF6FF', paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  smallPillDanger: { backgroundColor: '#FFF1F3' },
  smallPillText: { color: BLUE, fontSize: 11, fontWeight: '900' },
  smallPillTextDanger: { color: RED },
  receiptPreview: { borderRadius: 10, borderWidth: 1, borderColor: '#DDE2E8', backgroundColor: '#FBFDFF', padding: 14 },
  receiptTitle: { color: '#273342', fontSize: 15, fontWeight: '900', textAlign: 'center' },
  receiptLine: { height: 1, backgroundColor: '#DDE2E8', marginVertical: 10 },
  receiptText: { color: '#4B5563', fontSize: 12, fontWeight: '800', marginBottom: 6 },
  invoicePreview: { borderRadius: 10, borderWidth: 1, borderColor: '#DDE2E8', backgroundColor: '#FBFDFF', padding: 14 },
  invoicePreviewTop: { flexDirection: 'row', alignItems: 'center' },
  previewLogo: { width: 46, height: 46, borderRadius: 8, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginRight: 10, overflow: 'hidden' },
  previewLogoImage: { width: 46, height: 46 },
  previewLogoText: { color: BLUE, fontSize: 10, fontWeight: '900' },
  previewCompany: { color: '#273342', fontSize: 16, fontWeight: '900' },
  signatureText: { alignSelf: 'flex-end', color: '#273342', fontSize: 11, fontWeight: '900', marginTop: 12, borderTopWidth: 1, borderTopColor: '#9AA1AD', paddingTop: 5 },
  footerPreview: { color: '#687080', fontSize: 11, fontWeight: '800', textAlign: 'center', marginTop: 12 },
  swatchRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  swatch: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  swatchActive: { borderWidth: 3, borderColor: '#111827' },
  themePreview: { minHeight: 112, borderRadius: 12, padding: 16, justifyContent: 'space-between' },
  themePreviewTitle: { color: COLORS.white, fontSize: 18, fontWeight: '900' },
  themePreviewButton: { alignSelf: 'flex-start', height: 38, borderRadius: 8, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  themePreviewButtonText: { color: COLORS.white, fontSize: 13, fontWeight: '900' },
  languageRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#EEF2F5' },
  languageIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  languageIconText: { color: BLUE, fontSize: 12, fontWeight: '900' },
  emptyPanel: { minHeight: 130, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  emptyText: { color: '#7D8592', fontSize: 13, fontWeight: '800', textAlign: 'center' },
});
