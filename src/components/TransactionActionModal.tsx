import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../constants/theme';

type ActionItemProps = {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  action: string;
  onPress: () => void;
};

type ActionGroup = {
  title: string;
  items: Omit<ActionItemProps, 'onPress'>[];
};

type Props = {
  visible: boolean;
  onClose: () => void;
  onAction?: (action: string) => void;
};

function ActionItem({ icon, title, onPress }: ActionItemProps) {
  return (
    <TouchableOpacity style={styles.actionItem} activeOpacity={0.78} onPress={onPress}>
      <View style={styles.actionIconBox}>
        <MaterialCommunityIcons name={icon} size={27} color="#087CC1" />
      </View>
      <Text style={styles.actionItemText} numberOfLines={2} allowFontScaling={false}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

export default function TransactionActionModal({ visible, onClose, onAction }: Props) {
  const { t } = useTranslation();

  const groups: ActionGroup[] = [
    {
      title: t('modal.sale_transactions'),
      items: [
        { action: 'sale_invoice', icon: 'file-document-edit-outline', title: t('modal.sale_invoice_short') },
        { action: 'payment_in', icon: 'cash-plus', title: t('modal.payment_in') },
        { action: 'sale_return', icon: 'keyboard-return', title: t('modal.sale_return_short') },
        { action: 'sale_order', icon: 'clipboard-arrow-up-outline', title: t('modal.sale_order') },
        { action: 'estimate', icon: 'file-document-outline', title: t('modal.estimate_short') },
        { action: 'delivery_note', icon: 'truck-delivery-outline', title: t('modal.delivery_note') },
      ],
    },
    {
      title: t('modal.purchase_transactions'),
      items: [
        { action: 'purchase', icon: 'cart-outline', title: t('modal.purchase') },
        { action: 'payment_out', icon: 'cash-minus', title: t('modal.payment_out') },
        { action: 'purchase_return', icon: 'keyboard-return', title: t('modal.purchase_return_short') },
        { action: 'purchase_order', icon: 'clipboard-arrow-down-outline', title: t('modal.purchase_order') },
      ],
    },
    {
      title: t('modal.other_transactions'),
      items: [
        { action: 'expense', icon: 'wallet-outline', title: t('modal.expense') },
        { action: 'party_transfer', icon: 'swap-horizontal', title: t('modal.party_transfer_short') },
      ],
    },
  ];

  const handleAction = (action: string) => {
    onClose();
    onAction?.(action);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPressOut={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.sheet}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
              {groups.map((group) => (
                <View key={group.title} style={styles.section}>
                  <Text style={styles.sectionTitle} allowFontScaling={false}>
                    {group.title}
                  </Text>
                  <View style={styles.actionGrid}>
                    {group.items.map((item) => (
                      <ActionItem key={`${group.title}-${item.title}`} {...item} onPress={() => handleAction(item.action)} />
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity style={styles.closeBtn} activeOpacity={0.82} onPress={onClose}>
              <Ionicons name="close" size={28} color={COLORS.white} />
            </TouchableOpacity>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 54,
  },
  sheet: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    maxHeight: '82%',
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 66,
    overflow: 'visible',
  },
  scrollContent: {
    paddingBottom: 0,
  },
  section: {
    marginBottom: 14,
  },
  sectionTitle: {
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -3,
  },
  actionItem: {
    width: '25%',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 3,
  },
  actionIconBox: {
    width: 54,
    height: 54,
    borderRadius: 13,
    backgroundColor: '#F0FAFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 7,
  },
  actionItemText: {
    color: '#4A4C55',
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '600',
    textAlign: 'center',
    width: '100%',
  },
  closeBtn: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    backgroundColor: '#20242A',
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 5,
  },
});
