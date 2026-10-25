import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { DbRow } from '../../repositories/BaseRepository';
import { repositories } from '../../repositories/Repositories';
import { useAuthStore } from '../../store/useAuthStore';

type BalanceType = 'receivable' | 'payable';
type PartyKind = 'customer' | 'supplier';

export default function AddPartyScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const isEditMode = route?.params?.mode === 'edit';
  const initialParty = route?.params?.party;
  const routePartyKind = route?.params?.partyKind as PartyKind | undefined;
  const initialPartyKind = initialParty?.kind as PartyKind | undefined;
  const companyId = useAuthStore((state) => state.companyId);

  const initialCreditLimitNum = Number(initialParty?.credit_limit ?? initialParty?.creditLimit ?? 0);
  const [hasCreditLimit, setHasCreditLimit] = useState(initialCreditLimitNum > 0);
  const [creditLimit, setCreditLimit] = useState(initialCreditLimitNum > 0 ? String(initialCreditLimitNum) : '');

  const [name, setName] = useState(initialParty?.name ?? '');
  const [phone, setPhone] = useState(initialParty?.phone ?? '');
  const [openingBalance, setOpeningBalance] = useState(initialParty?.openingBalance ?? '');
  const [balanceType, setBalanceType] = useState<BalanceType>(
    initialParty?.balanceType ?? (routePartyKind === 'supplier' ? 'payable' : 'receivable'),
  );
  const [asOfDate] = useState(initialParty?.asOfDate ?? new Date().toLocaleDateString('en-GB'));
  const [billingAddress, setBillingAddress] = useState(initialParty?.billingAddress ?? '');
  const [email, setEmail] = useState(initialParty?.email ?? '');
  const [notes, setNotes] = useState(initialParty?.notes ?? '');
  const [moreVisible, setMoreVisible] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);

  useEffect(() => {
    if (!isEditMode || !initialParty?.id) return;
    let isMounted = true;
    const loadDetails = async () => {
      try {
        const partyKind = getPartyKind();
        const repository = partyKind === 'customer' ? repositories.customers : repositories.suppliers;
        const record = await repository.findById(String(initialParty.id));
        if (record && isMounted) {
          const limit = Number(record.credit_limit ?? 0) || 0;
          if (limit > 0) {
            setHasCreditLimit(true);
            setCreditLimit(String(limit));
          }
        }
      } catch (err) {
        console.warn('Could not load party credit limit:', err);
      }
    };
    loadDetails();
    return () => {
      isMounted = false;
    };
  }, [isEditMode, initialParty?.id]);

  const title = isEditMode ? t('party.edit_party') : t('party.add_new_party');
  const primaryActionText = isEditMode ? t('party.update_party') : t('party.save_party');

  const infoText = useMemo(() => t('party.info_text'), [t]);

  const getPartyKind = (): PartyKind => initialPartyKind ?? routePartyKind ?? (balanceType === 'receivable' ? 'customer' : 'supplier');

  const handleSaveParty = async (saveAndNew = false) => {
    if (!name.trim()) {
      Alert.alert(t('party.validation_title'), t('party.name_required'));
      return;
    }

    if (!companyId) {
      Alert.alert(t('party.validation_title'), 'Please log in before saving party data.');
      return;
    }

    try {
      const partyKind = getPartyKind();
      const entityType = partyKind === 'customer' ? 'customers' : 'suppliers';
      const repository = partyKind === 'customer' ? repositories.customers : repositories.suppliers;
      const balanceAmount = Number.parseFloat(openingBalance) || 0;
      const signedBalance =
        partyKind === 'supplier'
          ? (balanceType === 'payable' ? Math.abs(balanceAmount) : -Math.abs(balanceAmount))
          : (balanceType === 'payable' ? -Math.abs(balanceAmount) : Math.abs(balanceAmount));
      const existing = isEditMode && initialParty?.id ? await repository.findById(String(initialParty.id)) : null;
      const operation = existing ? 'update' : 'create';
      const finalCreditLimit = hasCreditLimit ? Math.max(0, Number.parseFloat(creditLimit) || 0) : 0;
      const payload = {
        company_id: companyId,
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        address: billingAddress.trim() || null,
        opening_balance: signedBalance,
        current_balance: existing && existing.current_balance !== undefined ? existing.current_balance : signedBalance,
        credit_limit: finalCreditLimit,
        status: 'active',
        sync_status: 'synced',
      } as Partial<DbRow>;

      const savedParty = existing ? await repository.update(String(initialParty.id), payload) : await repository.create(payload);

      await repositories.activityLogs.record({
        companyId,
        entityType,
        entityId: savedParty.id,
        action: operation,
        message: `${operation === 'create' ? 'Created' : 'Updated'} party ${name.trim()}.`,
      });

      if (saveAndNew) {
        setName('');
        setPhone('');
        setOpeningBalance('');
        setBalanceType(routePartyKind === 'supplier' ? 'payable' : 'receivable');
        setHasCreditLimit(false);
        setCreditLimit('');
        setBillingAddress('');
        setEmail('');
        setNotes('');
        return;
      }

      navigation.goBack();
    } catch (error) {
      console.error('Error saving party:', error);
      Alert.alert(t('party.validation_title'), t('party.save_failed'));
    }
  };

  const confirmDelete = async () => {
    if (!companyId || !initialParty?.id) {
      setDeleteVisible(false);
      setMoreVisible(false);
      navigation.goBack();
      return;
    }

    try {
      const partyKind = getPartyKind();
      const entityType = partyKind === 'customer' ? 'customers' : 'suppliers';
      const repository = partyKind === 'customer' ? repositories.customers : repositories.suppliers;
      await repository.softDelete(String(initialParty.id));
      await repositories.activityLogs.record({
        companyId,
        entityType,
        entityId: String(initialParty.id),
        action: 'delete',
        message: `Deleted party ${name.trim() || String(initialParty.name ?? '')}.`,
      });
      setDeleteVisible(false);
      setMoreVisible(false);
      navigation.goBack();
    } catch {
      Alert.alert(t('party.validation_title'), t('party.save_failed'));
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color={COLORS.textDark} />
        </TouchableOpacity>

        <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>
          {title}
        </Text>

        <TouchableOpacity style={styles.headerIcon} onPress={() => handleSaveParty(false)}>
          <Ionicons name="checkmark" size={25} color="#0078B8" />
        </TouchableOpacity>

        {isEditMode ? (
          <TouchableOpacity style={styles.headerIcon} onPress={() => setMoreVisible(true)}>
            <Ionicons name="ellipsis-vertical" size={22} color="#667085" />
          </TouchableOpacity>
        ) : (
          <View style={styles.headerIcon} />
        )}
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardWrap}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.formCard}>
            <View style={styles.floatingLabelWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>{t('party.party_name_required')}</Text>
              <TextInput
                style={[styles.input, styles.primaryInput]}
                value={name}
                onChangeText={setName}
                placeholder={t('party.party_name_placeholder')}
                placeholderTextColor="#A0A5B0"
                autoFocus={!isEditMode}
                allowFontScaling={false}
              />
            </View>

            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder={t('party.contact_number')}
              placeholderTextColor="#A0A5B0"
              keyboardType="phone-pad"
              maxLength={14}
              allowFontScaling={false}
            />

            <View style={styles.balanceRow}>
              <View style={styles.balanceInputWrap}>
                <TextInput
                  style={[styles.input, styles.balanceInput]}
                  value={openingBalance}
                  onChangeText={setOpeningBalance}
                  placeholder={t('party.opening_balance_short')}
                  placeholderTextColor="#A0A5B0"
                  keyboardType="numeric"
                  allowFontScaling={false}
                />
                <Ionicons name="information-circle-outline" size={20} color="#0078B8" style={styles.infoIcon} />
              </View>

              <View style={styles.dateField}>
                <Text style={styles.dateLabel} allowFontScaling={false}>{t('party.as_of_date')}</Text>
                <View style={styles.dateContent}>
                  <Text style={styles.dateText} allowFontScaling={false}>{asOfDate}</Text>
                  <Ionicons name="calendar-outline" size={20} color="#0078B8" />
                </View>
              </View>
            </View>

            <View style={styles.radioRow}>
              <TouchableOpacity style={styles.radioOption} onPress={() => setBalanceType('receivable')}>
                <View style={[styles.radioOuter, balanceType === 'receivable' && styles.receiveRadioOuter]}>
                  {balanceType === 'receivable' ? <View style={styles.receiveRadioInner} /> : null}
                </View>
                <Text
                  style={[
                    styles.radioText,
                    balanceType === 'receivable' ? styles.receiveText : styles.inactiveRadioText,
                  ]}
                  allowFontScaling={false}
                >
                  {t('party.to_receive')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.radioOption} onPress={() => setBalanceType('payable')}>
                <View style={[styles.radioOuter, balanceType === 'payable' && styles.payRadioOuter]}>
                  {balanceType === 'payable' ? <View style={styles.payRadioInner} /> : null}
                </View>
                <Text
                  style={[
                    styles.radioText,
                    balanceType === 'payable' ? styles.payText : styles.inactiveRadioText,
                  ]}
                  allowFontScaling={false}
                >
                  {t('party.to_pay')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Credit Limit Setting (Workable & Unlocked) */}
          <View style={styles.creditLimitCard}>
            <View style={styles.creditLimitHeader}>
              <View style={styles.creditLimitTitleRow}>
                <View style={styles.creditLimitIconWrap}>
                  <Ionicons name="speedometer-outline" size={20} color="#0078B8" />
                </View>
                <View style={styles.creditLimitInfo}>
                  <Text style={styles.creditLimitTitle} allowFontScaling={false}>
                    {t('party.set_credit_limit')}
                  </Text>
                  <Text style={styles.creditLimitSubtitle} allowFontScaling={false}>
                    {t('party.credit_limit_hint')}
                  </Text>
                </View>
                <Switch
                  value={hasCreditLimit}
                  onValueChange={(val) => {
                    setHasCreditLimit(val);
                    if (!val) setCreditLimit('');
                  }}
                  trackColor={{ false: '#D0D5DD', true: '#B9E6FE' }}
                  thumbColor={hasCreditLimit ? '#0078B8' : '#FFFFFF'}
                />
              </View>
            </View>

            {hasCreditLimit ? (
              <View style={styles.creditLimitBody}>
                <View style={styles.creditLimitInputWrap}>
                  <Text style={styles.currencyPrefix} allowFontScaling={false}>৳</Text>
                  <TextInput
                    style={styles.creditLimitInput}
                    value={creditLimit}
                    onChangeText={setCreditLimit}
                    placeholder={t('party.enter_credit_limit')}
                    placeholderTextColor="#A0A5B0"
                    keyboardType="numeric"
                    allowFontScaling={false}
                  />
                  {creditLimit ? (
                    <TouchableOpacity onPress={() => setCreditLimit('')} style={styles.clearBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Ionicons name="close-circle" size={18} color="#98A2B3" />
                    </TouchableOpacity>
                  ) : null}
                </View>

                <View style={styles.quickLimitChips}>
                  {[10000, 25000, 50000, 100000].map((amt) => (
                    <TouchableOpacity
                      key={amt}
                      style={[
                        styles.quickChip,
                        creditLimit === String(amt) && styles.quickChipActive,
                      ]}
                      onPress={() => setCreditLimit(String(amt))}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          creditLimit === String(amt) && styles.quickChipTextActive,
                        ]}
                        allowFontScaling={false}
                      >
                        ৳{amt >= 100000 ? `${amt / 100000}L` : `${amt / 1000}k`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}
          </View>

          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionTitle} allowFontScaling={false}>{t('party.addresses')}</Text>
          </View>

          <View style={styles.addressCard}>
            <TextInput
              style={[styles.input, styles.addressInput]}
              value={billingAddress}
              onChangeText={setBillingAddress}
              placeholder={t('party.billing_address')}
              placeholderTextColor="#A0A5B0"
              multiline
              allowFontScaling={false}
            />

            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder={t('party.email_address')}
              placeholderTextColor="#A0A5B0"
              keyboardType="email-address"
              autoCapitalize="none"
              allowFontScaling={false}
            />

            <TextInput
              style={[styles.input, styles.notesInput]}
              value={notes}
              onChangeText={setNotes}
              placeholder={t('party.notes')}
              placeholderTextColor="#A0A5B0"
              multiline
              allowFontScaling={false}
            />
          </View>

          <Text style={styles.infoText} allowFontScaling={false}>{infoText}</Text>

          {isEditMode ? (
            <TouchableOpacity style={styles.deleteWideButton} onPress={() => setDeleteVisible(true)}>
              <Ionicons name="trash-outline" size={18} color="#D9364A" />
              <Text style={styles.deleteWideText} allowFontScaling={false}>{t('party.delete_party')}</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.saveNewButton} onPress={() => handleSaveParty(true)}>
            <Text style={styles.saveNewText} allowFontScaling={false}>{t('party.save_and_new')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveButton} onPress={() => handleSaveParty(false)}>
            <Text style={styles.saveButtonText} allowFontScaling={false}>{primaryActionText}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={moreVisible} transparent animationType="fade" onRequestClose={() => setMoreVisible(false)}>
        <TouchableOpacity activeOpacity={1} style={styles.overlay} onPress={() => setMoreVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.moreSheet}>
              <TouchableOpacity style={styles.moreAction} onPress={() => setDeleteVisible(true)}>
                <Ionicons name="trash-outline" size={22} color="#D9364A" />
                <Text style={styles.moreDeleteText} allowFontScaling={false}>{t('party.delete_party')}</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <Modal visible={deleteVisible} transparent animationType="fade" onRequestClose={() => setDeleteVisible(false)}>
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle} allowFontScaling={false}>{t('party.delete_confirm_title')}</Text>
            <Text style={styles.confirmBody} allowFontScaling={false}>{t('party.delete_confirm_body')}</Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity style={styles.cancelButton} onPress={() => setDeleteVisible(false)}>
                <Text style={styles.cancelText} allowFontScaling={false}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmDeleteButton} onPress={confirmDelete}>
                <Text style={styles.confirmDeleteText} allowFontScaling={false}>{t('party.delete_party')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  header: {
    height: 64,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEFF3',
  },
  headerIcon: {
    width: 40,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 20,
    fontWeight: '700',
    marginLeft: 10,
  },
  keyboardWrap: {
    flex: 1,
    backgroundColor: '#F4F7FA',
  },
  scrollContent: {
    paddingBottom: 110,
  },
  formCard: {
    backgroundColor: COLORS.white,
    padding: 24,
    paddingBottom: 18,
  },
  floatingLabelWrap: {
    position: 'relative',
    marginBottom: 24,
  },
  floatingLabel: {
    position: 'absolute',
    left: 18,
    top: -10,
    zIndex: 2,
    backgroundColor: COLORS.white,
    paddingHorizontal: 5,
    color: '#0078B8',
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    minHeight: 56,
    borderWidth: 1.3,
    borderColor: '#AEB5BE',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    color: COLORS.textDark,
    fontSize: 15,
    paddingHorizontal: 18,
    paddingVertical: 12,
    marginBottom: 22,
  },
  primaryInput: {
    borderColor: '#0078B8',
    borderWidth: 2,
    minHeight: 78,
    marginBottom: 0,
    fontSize: 16,
    fontWeight: '700',
  },
  balanceRow: {
    flexDirection: 'row',
    gap: 20,
  },
  balanceInputWrap: {
    flex: 1,
    position: 'relative',
  },
  balanceInput: {
    paddingRight: 42,
    marginBottom: 0,
  },
  infoIcon: {
    position: 'absolute',
    right: 12,
    top: 18,
  },
  dateField: {
    flex: 1,
    minHeight: 56,
    borderWidth: 1.3,
    borderColor: '#AEB5BE',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  dateLabel: {
    position: 'absolute',
    top: -10,
    left: 18,
    backgroundColor: COLORS.white,
    color: '#858B96',
    fontSize: 12,
    paddingHorizontal: 5,
  },
  dateContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dateText: {
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '700',
  },
  radioRow: {
    flexDirection: 'row',
    gap: 42,
    paddingTop: 18,
    paddingLeft: 4,
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
  },
  radioOuter: {
    width: 25,
    height: 25,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#CDD2DA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  receiveRadioOuter: {
    borderColor: '#18A976',
  },
  payRadioOuter: {
    borderColor: '#5AAED7',
  },
  receiveRadioInner: {
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#18A976',
  },
  payRadioInner: {
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#5AAED7',
  },
  radioText: {
    fontSize: 14,
    fontWeight: '700',
  },
  receiveText: {
    color: '#18A976',
  },
  payText: {
    color: '#C53E55',
  },
  inactiveRadioText: {
    color: '#B8BDC6',
  },
  creditLimitCard: {
    backgroundColor: COLORS.white,
    marginTop: 1,
    borderTopWidth: 1,
    borderTopColor: '#EEF1F4',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  creditLimitHeader: {
    justifyContent: 'center',
  },
  creditLimitTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  creditLimitIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E8F5FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  creditLimitInfo: {
    flex: 1,
  },
  creditLimitTitle: {
    color: '#1D2939',
    fontSize: 15,
    fontWeight: '700',
  },
  creditLimitSubtitle: {
    color: '#667085',
    fontSize: 12,
    marginTop: 2,
  },
  creditLimitBody: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F2F4F7',
  },
  creditLimitInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: 8,
    backgroundColor: '#FAFCFF',
    paddingHorizontal: 12,
  },
  currencyPrefix: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0078B8',
    marginRight: 6,
  },
  creditLimitInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#1D2939',
    paddingVertical: 0,
  },
  clearBtn: {
    padding: 4,
  },
  quickLimitChips: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F2F4F7',
    borderWidth: 1,
    borderColor: '#E4E7EC',
  },
  quickChipActive: {
    backgroundColor: '#E8F5FD',
    borderColor: '#0078B8',
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475467',
  },
  quickChipTextActive: {
    color: '#0078B8',
    fontWeight: '700',
  },
  sectionTitleWrap: {
    height: 64,
    backgroundColor: COLORS.white,
    borderBottomWidth: 6,
    borderBottomColor: '#EF1744',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  sectionTitle: {
    color: '#C62B54',
    fontSize: 15,
    fontWeight: '800',
  },
  addressCard: {
    backgroundColor: COLORS.white,
    padding: 24,
  },
  addressInput: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  notesInput: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  infoText: {
    color: '#343844',
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'center',
    paddingHorizontal: 28,
    paddingVertical: 26,
  },
  deleteWideButton: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 22,
    backgroundColor: '#FFF0F2',
    marginBottom: 10,
  },
  deleteWideText: {
    color: '#D9364A',
    fontSize: 13,
    fontWeight: '800',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 66,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: -2 },
  },
  saveNewButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: '#EEF1F4',
  },
  saveNewText: {
    color: '#5E6673',
    fontSize: 15,
    fontWeight: '700',
  },
  saveButton: {
    flex: 1,
    backgroundColor: '#EF1744',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '800',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  moreSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingVertical: 12,
  },
  moreAction: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 24,
  },
  moreDeleteText: {
    color: '#D9364A',
    fontSize: 15,
    fontWeight: '800',
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  confirmCard: {
    width: '100%',
    borderRadius: 14,
    backgroundColor: COLORS.white,
    padding: 22,
  },
  confirmTitle: {
    color: COLORS.textDark,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 10,
  },
  confirmBody: {
    color: '#5C6470',
    fontSize: 13,
    lineHeight: 20,
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 22,
  },
  cancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#F2F4F7',
  },
  cancelText: {
    color: '#515866',
    fontSize: 13,
    fontWeight: '800',
  },
  confirmDeleteButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#EF1744',
  },
  confirmDeleteText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '800',
  },
});
