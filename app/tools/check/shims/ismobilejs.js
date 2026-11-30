const d = { phone: false, tablet: false, device: false, universal: false, ipod: false };
export default function isMobile() { return { apple: {...d}, amazon: {...d}, android: {...d}, windows: {...d}, other: { blackberry:false, blackberry10:false, opera:false, firefox:false, chrome:false, device:false }, phone:false, tablet:false, any:false }; }
