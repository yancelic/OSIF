import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

export interface WidgetContactItem {
  id: string;
  name: string;
  days: number;
  age?: number | null;
  giftStatus?: string;
  buyGift?: number;
}

export interface OSIFWidgetProps {
  contacts: WidgetContactItem[];
}

export const OSIFWidget: React.FC<OSIFWidgetProps> = ({ contacts }) => {
  const topContacts = contacts.slice(0, 3);

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#F4FDFB',
        borderRadius: 24,
        padding: 16,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
      clickAction="OPEN_APP"
    >
      {/* Başlık Alanı */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
        }}
      >
        <FlexWidget
          style={{
            backgroundColor: '#830A48',
            borderRadius: 10,
            paddingHorizontal: 8,
            paddingVertical: 3,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <TextWidget
            text="OSIF"
            style={{
              fontSize: 12,
              fontWeight: 'bold',
              color: '#FFFFFF',
            }}
          />
        </FlexWidget>
        <TextWidget
          text="Hızlı Bakış"
          style={{
            fontSize: 11,
            color: '#7C4B60',
          }}
        />
      </FlexWidget>

      {/* Kişiler Listesi */}
      {topContacts.length === 0 ? (
        <FlexWidget
          style={{
            flex: 1,
            width: 'match_parent',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <TextWidget
            text="Yaklaşan özel gün yok"
            style={{
              fontSize: 12,
              color: '#7C4B60',
            }}
          />
        </FlexWidget>
      ) : (
        <FlexWidget
          style={{
            flex: 1,
            width: 'match_parent',
            flexDirection: 'column',
            justifyContent: 'space-around',
          }}
        >
          {topContacts.map((c) => {
            const daysText = c.days === 0 ? 'Bugün!' : `${c.days} gün`;
            const showGift = (c.buyGift ?? 1) === 1;
            const statusText = showGift
              ? c.giftStatus === 'ready'
                ? 'Hediye: Hazır'
                : c.giftStatus === 'searching'
                  ? 'Hediye: Araştırılıyor'
                  : 'Hediye: Başlanmadı'
              : (c.age ? `${c.age}. yaş` : 'Doğum günü');

            const pillBg =
              c.days === 0
                ? '#52FFB8'
                : c.days <= 7
                  ? '#FAB2EA'
                  : '#D0FEF5';

            return (
              <FlexWidget
                key={c.id}
                style={{
                  width: 'match_parent',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingVertical: 3,
                }}
              >
                <FlexWidget
                  style={{
                    flexDirection: 'column',
                    justifyContent: 'center',
                  }}
                >
                  <TextWidget
                    text={c.name}
                    style={{
                      fontSize: 13,
                      fontWeight: 'bold',
                      color: '#4A051C',
                    }}
                  />
                  <TextWidget
                    text={statusText}
                    style={{
                      fontSize: 10,
                      color: '#7C4B60',
                    }}
                  />
                </FlexWidget>

                <FlexWidget
                  style={{
                    backgroundColor: pillBg,
                    borderRadius: 12,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <TextWidget
                    text={daysText}
                    style={{
                      fontSize: 11,
                      fontWeight: 'bold',
                      color: '#4A051C',
                    }}
                  />
                </FlexWidget>
              </FlexWidget>
            );
          })}
        </FlexWidget>
      )}
    </FlexWidget>
  );
};
