import React, { useCallback, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import { listProducts } from '../../services/InventoryQueryService';

type ItemRow = {
  id: string;
  name: string;
  salePrice: number;
  purchasePrice: number;
  stock: number;
  unit?: string;
  secondary_unit?: string | null;
  conversion_rate?: number | null;
  category?: string | null;
  image_uri?: string | null;
};

const formatMoney = (amount: number) => `\u09F3 ${amount.toFixed(2)}`;

export default function ItemsScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<any>();
  const companyId = useAuthStore((state) => state.companyId);
  const [items, setItems] = useState<ItemRow[]>([]);
  const [shareItem, setShareItem] = useState<ItemRow | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listProducts(companyId)
        .then((rows) => {
          if (!active) return;
          setItems(rows.map((row) => ({
            id: row.id,
            name: row.name,
            salePrice: Number(row.sale_price ?? 0),
            purchasePrice: Number(row.purchase_price ?? 0),
            stock: Number(row.current_stock ?? 0),
            unit: row.unit,
            secondary_unit: row.secondary_unit,
            conversion_rate: row.conversion_rate,
            category: row.category_name ?? null,
            image_uri: row.image_uri ?? null,
          })));
        })
        .catch((error) => {
          console.warn('Failed to load items', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  const buildShareMessage = (item: ItemRow) =>
    t('items.share_message', {
      name: item.name,
      salePrice: formatMoney(item.salePrice),
      purchasePrice: formatMoney(item.purchasePrice),
      stock: item.stock.toFixed(1),
    });

  const shareSelectedItem = async () => {
    if (!shareItem) return;

    await Share.share({ message: buildShareMessage(shareItem) });
    setShareItem(null);
  };

  const renderItem = ({ item }: { item: ItemRow }) => {
    const hasConversion = !!item.secondary_unit && item.secondary_unit !== item.unit && Number(item.conversion_rate) > 1;
    const secondaryStock = hasConversion ? item.stock * Number(item.conversion_rate) : 0;

    return (
      <TouchableOpacity
        style={styles.itemRow}
        activeOpacity={0.84}
        onPress={() =>
          navigation.navigate('ItemDetails', {
            item: {
              id: item.id,
              name: item.name,
              salePrice: item.salePrice,
              purchasePrice: item.purchasePrice,
              stock: item.stock,
              unit: item.unit ?? '',
              secondary_unit: item.secondary_unit,
              conversion_rate: item.conversion_rate,
              category: item.category ?? '',
              image_uri: item.image_uri,
            },
          })
        }
      >
        <View style={styles.rowHeader}>
          {item.image_uri ? (
            <Image source={{ uri: item.image_uri }} style={styles.itemThumb} />
          ) : null}
          <View style={styles.nameWrap}>
            <Text style={styles.itemName} numberOfLines={1} allowFontScaling={false}>
              {item.name}
            </Text>
            {item.unit ? (
              <View style={styles.unitBadge}>
                <Text style={styles.unitText} allowFontScaling={false}>
                  {hasConversion ? `1 ${item.unit} = ${item.conversion_rate} ${item.secondary_unit}` : item.unit}
                </Text>
              </View>
            ) : null}
          </View>

          <TouchableOpacity style={styles.shareButton} activeOpacity={0.75} onPress={() => setShareItem(item)}>
            <Ionicons name="arrow-redo" size={24} color="#8D92A0" />
          </TouchableOpacity>
        </View>

        <View style={styles.detailsRow}>
          <View style={styles.detailCol}>
            <Text style={styles.label} allowFontScaling={false}>{t('items.sale_price')}</Text>
            <Text style={styles.amount} allowFontScaling={false}>{formatMoney(item.salePrice)}</Text>
          </View>

          <View style={styles.detailCol}>
            <Text style={styles.label} allowFontScaling={false}>{t('items.purchase_price')}</Text>
            <Text style={styles.amount} allowFontScaling={false}>{formatMoney(item.purchasePrice)}</Text>
          </View>

          <View style={styles.stockCol}>
            <Text style={styles.label} allowFontScaling={false}>{t('items.in_stock')}</Text>
            <Text style={styles.stockText} allowFontScaling={false}>
              {item.stock.toFixed(1)} {item.unit || ''}
            </Text>
            {hasConversion ? (
              <Text style={{ fontSize: 11, color: '#087EA3', fontWeight: '600' }} allowFontScaling={false}>
                ({secondaryStock.toFixed(0)} {item.secondary_unit})
              </Text>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="cube-outline" size={34} color="#9AA1AD" />
            <Text style={styles.emptyTitle} allowFontScaling={false}>{t('home.add_item')}</Text>
          </View>
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
      />

      <Modal visible={!!shareItem} transparent animationType="fade" onRequestClose={() => setShareItem(null)}>
        <TouchableOpacity activeOpacity={1} style={styles.modalOverlay} onPress={() => setShareItem(null)}>
          <TouchableWithoutFeedback>
            <View style={styles.shareSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} numberOfLines={1} allowFontScaling={false}>{t('items.share_item_details')}</Text>
                <TouchableOpacity style={styles.closeButton} activeOpacity={0.7} onPress={() => setShareItem(null)}>
                  <Ionicons name="close" size={28} color="#9294A5" />
                </TouchableOpacity>
              </View>

              <View style={styles.shareOptions}>
                <TouchableOpacity style={styles.shareOption} activeOpacity={0.75} onPress={shareSelectedItem}>
                  <Ionicons name="logo-whatsapp" size={26} color="#12B886" />
                  <Text style={styles.shareLabel} allowFontScaling={false}>{t('common.whatsapp')}</Text>
                </TouchableOpacity>

                <View style={styles.optionDivider} />

                <TouchableOpacity style={styles.shareOption} activeOpacity={0.75} onPress={shareSelectedItem}>
                  <Ionicons name="chatbox-ellipses-outline" size={25} color="#D64E73" />
                  <Text style={styles.shareLabel} allowFontScaling={false}>{t('common.sms')}</Text>
                </TouchableOpacity>

                <View style={styles.optionDivider} />

                <TouchableOpacity style={styles.shareOption} activeOpacity={0.75} onPress={shareSelectedItem}>
                  <Ionicons name="ellipsis-horizontal" size={26} color="#7F818C" />
                  <Text style={styles.shareLabel} allowFontScaling={false}>{t('common.more')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F3F4',
  },
  listContent: {
    backgroundColor: COLORS.white,
    paddingBottom: 220,
  },
  itemRow: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#ECECF0',
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  itemThumb: {
    width: 38,
    height: 38,
    borderRadius: 8,
    marginRight: 10,
    backgroundColor: '#E5E7EB',
  },
  nameWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 12,
  },
  itemName: {
    color: COLORS.textDark,
    fontSize: 17,
    fontWeight: '700',
    flexShrink: 1,
  },
  unitBadge: {
    marginLeft: 14,
    backgroundColor: '#F0F0F4',
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  unitText: {
    color: '#858590',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  shareButton: {
    width: 30,
    height: 30,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  detailsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 20,
  },
  detailCol: {
    flex: 1,
    paddingRight: 10,
  },
  stockCol: {
    width: 96,
  },
  label: {
    color: '#898996',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  amount: {
    color: COLORS.textDark,
    fontSize: 13,
    fontWeight: '500',
  },
  stockText: {
    color: '#18B981',
    fontSize: 13,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'flex-end',
  },
  shareSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingTop: 24,
    paddingBottom: 24,
  },
  sheetHeader: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
  },
  sheetTitle: {
    color: COLORS.textDark,
    fontSize: 18,
    fontWeight: '700',
  },
  closeButton: {
    width: 44,
    height: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  shareOptions: {
    borderTopWidth: 1,
    borderTopColor: '#EEEEF2',
    marginTop: 12,
    paddingTop: 22,
    flexDirection: 'row',
    alignItems: 'center',
  },
  shareOption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  optionDivider: {
    width: 1,
    height: 54,
    backgroundColor: '#EEEEF2',
  },
  shareLabel: {
    color: '#53535D',
    fontSize: 13,
    fontWeight: '500',
  },
  emptyState: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyTitle: {
    color: '#7A8290',
    fontSize: 14,
    fontWeight: '800',
  },
});
