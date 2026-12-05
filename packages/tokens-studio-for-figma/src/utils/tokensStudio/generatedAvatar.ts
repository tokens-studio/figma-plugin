/* eslint-disable no-bitwise, no-plusplus, no-continue, no-mixed-operators */
// Generated avatars, ported from Tokens Studio (studio-on-rails,
// frontends/nuxt-vue/app/utils/generatedAvatar.ts) so an org or project without
// an image shows the same avatar here as in Studio. A seed must give the same
// output as Studio's generator: changing a path, a color, a list order or the
// order of random draws below changes the avatar, and generatedAvatar.test.ts
// pins seeds that Studio's own spec pins.
//
// One of seven brand silhouettes, big, turned and cropped by the avatar's
// edges, tone on tone in one brand hue. The shape is placed so that it meets
// every edge on purpose: clear of it or cut by it, never just touching.
// Projects carry their seed (avatar_seed); orgs use their id.
//
// The silhouettes are the Tokens Studio brand shapes: five from Coolshapes
// (https://coolshap.es, MIT), a gear and a shimmer. The comment on each
// Coolshape is its older name. The colors are the core ramps of the Tokens
// Studio brand tokens. Hex rather than tokens: an avatar is data derived from
// its seed and must look the same in every theme.

export type AvatarShapeName = 'flower-14' | 'flower-1' | 'moon-10' | 'shimmer' | 'flower-4' | 'misc-8' | 'gear';

export const AVATAR_SHAPES: Record<
AvatarShapeName,
{ box: number; d: string; fillRule?: 'evenodd' }
> = {
  // blobstar
  'flower-14': {
    box: 200,
    d: 'M60.87 29.427c14.184-35.236 64.076-35.236 78.26 0a25.028 25.028 0 0021.519 15.608c37.828 2.56 53.333 49.971 24.205 74.248a24.967 24.967 0 00-8.222 25.283c9.275 36.775-31.175 65.993-63.313 45.867a25.138 25.138 0 00-26.638 0c-32.138 20.126-72.587-9.092-63.313-45.867a24.967 24.967 0 00-8.221-25.283C-13.983 95.006 1.522 47.594 39.35 45.035A25.028 25.028 0 0060.87 29.427z',
  },
  // flower
  'flower-1': {
    box: 200,
    d: 'M150.005 128.863c66.681 38.481-49.997 105.828-49.997 28.861 0 76.967-116.658 9.62-49.997-28.861-66.681 38.481-66.681-96.207 0-57.727-66.681-38.48 49.997-105.827 49.997-28.86 0-76.967 116.657-9.62 49.997 28.86 66.66-38.48 66.66 96.208 0 57.727z',
  },
  // saw
  'moon-10': {
    box: 200,
    d: 'M130.084 13.766a47.102 47.102 0 0113.46 28.497c10.254-16.377 12.528-24.928 12.528-24.928 10.034 7.327 16.762 18.36 18.702 30.672a47.201 47.201 0 01-5.778 31.005c17.875-7.192 24.715-12.767 24.715-12.767a47.213 47.213 0 01-2.808 35.862 46.865 46.865 0 01-22.809 21.67c18.668 4.741 27.462 4.272 27.462 4.272-3.833 11.855-12.195 21.694-23.246 27.353a46.56 46.56 0 01-31.127 4.059c12.33 14.862 19.719 19.678 19.719 19.678a46.593 46.593 0 01-34.805 8.397 46.697 46.697 0 01-27.556-15.104c1.283 19.307 4.444 27.568 4.444 27.568a46.65 46.65 0 01-33.069-13.766 47.099 47.099 0 01-13.46-28.497c-10.254 16.378-12.528 24.928-12.528 24.928-10.034-7.327-16.761-18.36-18.702-30.671a47.198 47.198 0 015.778-31.005c-17.875 7.192-24.715 12.766-24.715 12.766a47.212 47.212 0 012.808-35.861 46.865 46.865 0 0122.809-21.671c-18.668-4.74-27.462-4.271-27.462-4.271C8.277 60.097 16.64 50.257 27.69 44.598a46.56 46.56 0 0131.127-4.059c-12.33-14.862-19.719-19.677-19.719-19.677a46.588 46.588 0 0134.805-8.398 46.704 46.704 0 0127.556 15.104C100.176 8.26 97.015 0 97.015 0a46.65 46.65 0 0133.069 13.766z',
  },
  // The website's earlier shimmer: a fuller four-point star than Coolshapes'
  // star-8 (it fills 0.39 of its box, star-8 0.25).
  shimmer: {
    box: 160,
    d: 'M73.0547 5.43917L73.0771 5.36077C75.0635 -1.60723 84.9379 -1.60723 86.9251 5.36077L86.9467 5.43917L87.0131 5.67357C91.5536 21.7068 100.124 36.3106 111.907 48.0937C123.69 59.8768 138.293 68.4467 154.327 72.9872L154.561 73.0528L154.64 73.0752C161.607 75.0624 161.607 84.936 154.64 86.9232C154.613 86.9309 154.587 86.9383 154.561 86.9456L154.327 87.0112C121.726 96.244 96.2451 121.724 87.0131 154.325L86.9467 154.559L86.9251 154.638C84.9379 161.605 75.0635 161.605 73.0771 154.638C73.0696 154.611 73.0621 154.585 73.0547 154.559L72.9891 154.325C68.4484 138.291 59.8783 123.688 48.0951 111.905C36.3119 100.122 21.7081 91.5516 5.67472 87.0112L5.44112 86.9456L5.36272 86.9232C-1.60528 84.936 -1.60528 75.0624 5.36272 73.0752L5.44112 73.0528L5.67472 72.9872C21.7081 68.4468 36.3121 59.8769 48.0953 48.0938C59.8785 36.3108 68.4486 21.7069 72.9891 5.67357L73.0547 5.43917Z',
  },
  // sun
  'flower-4': {
    box: 200,
    d: 'M171.219 80.917C189.016 84.94 200 91.155 200 100c0 8.845-10.984 15.061-28.781 19.083 13.403 12.382 19.807 23.257 15.385 30.917-4.423 7.66-17.043 7.551-34.468 2.135 5.416 17.425 5.525 30.045-2.135 34.468-7.66 4.422-18.536-1.983-30.918-15.386C115.061 189.016 108.845 200 100 200c-8.845 0-15.06-10.984-19.083-28.781-12.381 13.402-23.256 19.806-30.916 15.384-7.66-4.423-7.551-17.043-2.135-34.468C30.44 157.551 17.82 157.66 13.398 150c-4.422-7.66 1.982-18.535 15.385-30.917C10.984 115.061 0 108.845 0 100c0-8.845 10.984-15.061 28.783-19.083C15.38 68.535 8.976 57.66 13.398 50c4.423-7.66 17.043-7.551 34.468-2.135C42.45 30.44 42.34 17.82 50 13.397c7.66-4.422 18.535 1.982 30.916 15.384C84.94 10.984 91.155 0 100 0c8.845 0 15.061 10.984 19.083 28.783 12.382-13.404 23.258-19.808 30.918-15.386 7.66 4.423 7.551 17.043 2.135 34.468 17.425-5.416 30.045-5.525 34.468 2.135 4.422 7.66-1.982 18.535-15.385 30.917z',
  },
  // swirl
  'misc-8': {
    box: 200,
    d: 'M159.603 4.119c20.424 5.543 26.833 22.173 25.137 37.14-1.681 14.832-17.516 28.046-40.735 27.19 6.323.493 26.219 7.822 30.262 25.472 4.19 18.293-5.181 29.59-16.758 35.477-18.166 9.237-38.227 9.211-55.509 8.102 10.621 5.911 25.831 16.991 27.753 34.027 1.923 17.037-12.568 33.26-41.894 27.163-29.326-6.098-84.992-31.19-70.174-74.281 5.942-17.279 25.406-23.795 36.658-26.054 4.87-.977 19.376-3.326 39.8-3.326-24.487-2.356-62.526-14.412-64.413-41.575C25.956-.87 123.06-5.8 159.603 4.12z',
  },
  // wheel
  gear: {
    box: 160,
    fillRule: 'evenodd',
    d: 'M95.875 4.8C95.875 2.14903 93.726 0 91.075 0H68.675C66.024 0 63.875 2.14903 63.875 4.8V29.7846C63.875 34.0609 58.7047 36.2025 55.6809 33.1787L38.014 15.5118C36.1394 13.6372 33.1002 13.6373 31.2257 15.5118L15.3873 31.3507C13.5129 33.2252 13.5129 36.2644 15.3874 38.1389L33.054 55.8059C36.0777 58.8298 33.9361 64 29.6598 64H4.675C2.02403 64 -0.125 66.149 -0.125 68.8V91.2C-0.125 93.851 2.02403 96 4.675 96H29.6593C33.9357 96 36.0773 101.17 33.0534 104.194L15.3868 121.86C13.5122 123.735 13.5122 126.774 15.3868 128.649L31.2264 144.488C33.101 146.363 36.1402 146.363 38.0147 144.488L55.6808 126.822C58.7047 123.798 63.875 125.939 63.875 130.216V155.2C63.875 157.851 66.024 160 68.675 160H91.075C93.726 160 95.875 157.851 95.875 155.2V130.215C95.875 125.939 101.045 123.797 104.069 126.821L121.736 144.488C123.611 146.363 126.65 146.363 128.524 144.488L144.363 128.649C146.238 126.775 146.238 123.736 144.363 121.861L126.696 104.194C123.672 101.17 125.814 96 130.09 96H155.075C157.726 96 159.875 93.851 159.875 91.2V68.8C159.875 66.149 157.726 64 155.075 64H130.09C125.814 64 123.672 58.8297 126.696 55.8059L144.363 38.1389C146.238 36.2644 146.238 33.2252 144.363 31.3507L128.524 15.5117C126.65 13.6372 123.611 13.6372 121.736 15.5117L104.069 33.1787C101.045 36.2025 95.875 34.0609 95.875 29.7846V4.8Z',
  },
};

// Share of its box each silhouette fills, measured by rasterizing it. Scaling
// by it gives every shape the same visual weight, so the thin star is not
// drawn smaller than the round flowers.
const SHAPE_FILL: Record<AvatarShapeName, number> = {
  'flower-14': 0.69,
  'flower-1': 0.67,
  'moon-10': 0.64,
  shimmer: 0.39,
  'flower-4': 0.64,
  'misc-8': 0.58,
  gear: 0.6,
};

// The outer contour of each silhouette as x, y pairs in its box: 144 points at
// equal steps along the path (SVGPathElement.getPointAtLength), rounded. The
// placement search below measures with these instead of the curves.
const SHAPE_OUTLINES: Record<AvatarShapeName, readonly number[]> = {
  'flower-14': [61, 29, 63, 25, 65, 22, 68, 18, 71, 15, 74, 12, 78, 9, 82, 7, 86, 5, 90, 4, 94, 3, 99, 3, 103, 3, 108, 4, 112, 5, 116, 6, 120, 8, 124, 10, 128, 13, 131, 16, 134, 20, 136, 23, 138, 27, 140, 31, 142, 35, 145, 38, 149, 41, 153, 43, 157, 44, 161, 45, 166, 46, 170, 47, 174, 48, 178, 50, 182, 52, 186, 55, 189, 58, 192, 62, 194, 66, 196, 70, 198, 74, 199, 78, 200, 82, 200, 87, 200, 91, 199, 96, 198, 100, 196, 104, 194, 108, 192, 112, 189, 115, 186, 118, 183, 121, 180, 125, 178, 129, 176, 133, 176, 138, 176, 142, 177, 146, 178, 151, 178, 155, 178, 160, 177, 164, 176, 168, 174, 172, 172, 176, 170, 180, 167, 183, 164, 186, 160, 189, 156, 192, 152, 194, 148, 195, 144, 196, 139, 197, 135, 197, 130, 197, 126, 196, 122, 195, 118, 193, 114, 191, 110, 189, 106, 187, 101, 187, 97, 187, 92, 188, 88, 190, 84, 192, 80, 194, 76, 195, 72, 196, 68, 197, 63, 197, 59, 197, 54, 196, 50, 194, 46, 193, 42, 190, 38, 188, 35, 185, 32, 182, 29, 178, 27, 174, 25, 170, 24, 166, 23, 162, 22, 158, 22, 153, 22, 149, 23, 144, 24, 140, 24, 135, 23, 131, 21, 127, 19, 123, 16, 120, 13, 117, 10, 114, 7, 110, 5, 106, 3, 102, 1, 98, 0, 94, 0, 89, 0, 85, 1, 80, 2, 76, 3, 72, 5, 68, 7, 64, 10, 60, 13, 57, 16, 54, 20, 51, 24, 49, 28, 48, 32, 46, 36, 45, 41, 45, 45, 44, 49, 42, 53, 40, 56, 37, 59, 33],
  'flower-1': [150, 129, 155, 132, 160, 136, 164, 140, 168, 146, 170, 151, 171, 158, 170, 164, 167, 169, 164, 175, 160, 179, 155, 183, 150, 187, 144, 189, 139, 191, 133, 193, 126, 193, 120, 192, 115, 190, 110, 186, 106, 182, 103, 176, 101, 170, 100, 164, 100, 158, 100, 164, 99, 170, 97, 176, 94, 182, 90, 186, 86, 190, 80, 192, 74, 193, 67, 193, 61, 191, 56, 189, 50, 187, 45, 183, 40, 179, 36, 175, 33, 169, 30, 164, 29, 158, 30, 151, 32, 146, 36, 140, 40, 136, 45, 132, 50, 129, 44, 132, 39, 134, 33, 135, 27, 136, 20, 135, 15, 132, 10, 128, 6, 124, 3, 118, 2, 112, 0, 106, 0, 100, 0, 94, 2, 88, 3, 82, 6, 76, 10, 72, 15, 68, 20, 65, 27, 64, 33, 65, 39, 66, 44, 68, 50, 71, 45, 68, 40, 64, 36, 60, 32, 54, 30, 49, 29, 42, 30, 36, 33, 31, 36, 25, 40, 21, 45, 17, 50, 13, 56, 11, 61, 9, 67, 7, 74, 7, 80, 8, 85, 10, 90, 14, 94, 18, 97, 24, 99, 30, 100, 36, 100, 42, 100, 36, 101, 30, 103, 24, 106, 18, 110, 14, 115, 10, 120, 8, 126, 7, 133, 7, 139, 9, 144, 11, 150, 13, 155, 17, 160, 21, 164, 25, 167, 31, 170, 36, 171, 42, 170, 49, 168, 54, 164, 60, 160, 64, 155, 68, 150, 71, 156, 68, 161, 66, 167, 65, 173, 64, 180, 65, 185, 68, 190, 72, 194, 76, 197, 82, 198, 88, 200, 94, 200, 100, 200, 106, 198, 112, 197, 118, 194, 124, 190, 128, 185, 132, 180, 135, 173, 136, 167, 135, 161, 134, 156, 132],
  'moon-10': [130, 14, 134, 19, 138, 24, 141, 31, 143, 37, 144, 41, 148, 35, 151, 29, 154, 23, 156, 18, 162, 22, 166, 27, 170, 33, 172, 39, 174, 45, 175, 52, 175, 59, 174, 65, 172, 72, 170, 78, 174, 77, 180, 74, 186, 71, 192, 68, 195, 70, 196, 77, 196, 84, 195, 90, 193, 97, 190, 103, 187, 109, 182, 114, 177, 118, 172, 122, 171, 124, 177, 126, 184, 127, 190, 128, 195, 130, 192, 136, 189, 142, 184, 147, 179, 151, 174, 155, 168, 158, 161, 159, 154, 160, 148, 160, 141, 160, 146, 165, 150, 170, 155, 174, 160, 179, 156, 182, 150, 185, 144, 187, 137, 188, 130, 188, 124, 187, 117, 185, 111, 182, 105, 179, 100, 174, 99, 177, 100, 183, 101, 190, 102, 197, 100, 200, 93, 199, 87, 197, 81, 194, 75, 191, 70, 186, 66, 181, 62, 176, 59, 169, 57, 163, 56, 159, 52, 165, 49, 171, 46, 177, 44, 182, 38, 178, 34, 173, 30, 167, 28, 161, 26, 155, 25, 148, 25, 141, 26, 135, 28, 128, 30, 122, 26, 123, 20, 126, 14, 129, 8, 132, 5, 130, 4, 123, 4, 116, 5, 110, 7, 103, 10, 97, 13, 91, 18, 86, 23, 82, 28, 78, 29, 76, 23, 74, 16, 73, 10, 72, 5, 70, 8, 64, 11, 58, 16, 53, 21, 49, 26, 45, 32, 42, 39, 41, 46, 40, 52, 40, 59, 40, 54, 35, 50, 30, 45, 26, 40, 21, 44, 18, 50, 15, 56, 13, 63, 12, 70, 12, 76, 13, 83, 15, 89, 18, 95, 21, 100, 26, 101, 23, 100, 17, 99, 10, 98, 3, 100, 0, 107, 1, 113, 3, 119, 6, 125, 9],
  shimmer: [73, 5, 75, 2, 77, 1, 80, 0, 84, 1, 86, 3, 87, 6, 88, 10, 89, 13, 90, 16, 92, 19, 93, 22, 95, 25, 96, 28, 98, 30, 100, 33, 102, 36, 104, 38, 106, 41, 108, 44, 110, 46, 112, 48, 115, 51, 117, 53, 120, 55, 122, 57, 125, 59, 128, 61, 130, 63, 133, 64, 136, 66, 139, 67, 142, 69, 145, 70, 148, 71, 151, 72, 155, 73, 158, 75, 159, 77, 160, 80, 159, 84, 157, 86, 154, 87, 150, 88, 147, 89, 144, 90, 141, 92, 138, 93, 135, 95, 132, 96, 130, 98, 127, 100, 124, 102, 122, 104, 119, 106, 116, 108, 114, 110, 112, 112, 109, 115, 107, 117, 105, 120, 103, 122, 101, 125, 99, 128, 97, 130, 96, 133, 94, 136, 93, 139, 91, 142, 90, 145, 89, 148, 88, 151, 87, 155, 85, 158, 83, 159, 80, 160, 76, 159, 74, 157, 73, 154, 72, 150, 71, 147, 70, 144, 68, 141, 67, 138, 65, 135, 64, 132, 62, 130, 60, 127, 58, 124, 56, 122, 54, 119, 52, 116, 50, 114, 48, 112, 45, 109, 43, 107, 40, 105, 38, 103, 35, 101, 32, 99, 30, 97, 27, 96, 24, 94, 21, 93, 18, 91, 15, 90, 12, 89, 9, 88, 5, 87, 2, 85, 1, 83, 0, 80, 1, 76, 3, 74, 6, 73, 10, 72, 13, 71, 16, 70, 19, 68, 22, 67, 25, 65, 28, 64, 30, 62, 33, 60, 36, 58, 38, 56, 41, 54, 44, 52, 46, 50, 48, 48, 51, 45, 53, 43, 55, 40, 57, 38, 59, 35, 61, 32, 63, 30, 64, 27, 66, 24, 67, 21, 69, 18, 70, 15, 71, 12, 72, 9],
  'flower-4': [171, 81, 177, 82, 183, 84, 189, 87, 194, 90, 198, 94, 200, 100, 198, 106, 194, 110, 189, 113, 183, 116, 177, 118, 171, 119, 176, 123, 180, 128, 184, 133, 186, 138, 188, 144, 187, 150, 182, 154, 176, 156, 170, 156, 164, 155, 158, 154, 152, 152, 154, 158, 155, 164, 156, 170, 156, 176, 154, 182, 150, 187, 144, 188, 138, 186, 133, 184, 128, 180, 123, 176, 119, 171, 118, 177, 116, 183, 113, 189, 110, 194, 106, 198, 100, 200, 94, 198, 90, 194, 87, 189, 84, 183, 82, 177, 81, 171, 77, 176, 72, 180, 67, 184, 62, 186, 56, 188, 50, 187, 46, 182, 44, 176, 44, 170, 45, 164, 46, 158, 48, 152, 42, 154, 36, 155, 30, 156, 24, 156, 18, 154, 13, 150, 12, 144, 14, 138, 16, 133, 20, 128, 24, 123, 29, 119, 23, 118, 17, 116, 11, 113, 6, 110, 2, 106, 0, 100, 2, 94, 6, 90, 11, 87, 17, 84, 23, 82, 29, 81, 24, 77, 20, 72, 16, 67, 14, 62, 12, 56, 13, 50, 18, 46, 24, 44, 30, 44, 36, 45, 42, 46, 48, 48, 46, 42, 45, 36, 44, 30, 44, 24, 46, 18, 50, 13, 56, 12, 62, 14, 67, 16, 72, 20, 77, 24, 81, 29, 82, 23, 84, 17, 87, 11, 90, 6, 94, 2, 100, 0, 106, 2, 110, 6, 113, 11, 116, 17, 118, 23, 119, 29, 123, 24, 128, 20, 133, 16, 138, 14, 144, 12, 150, 13, 154, 18, 156, 24, 156, 30, 155, 36, 154, 42, 152, 48, 158, 46, 164, 45, 170, 44, 176, 44, 182, 46, 187, 50, 188, 56, 186, 62, 184, 67, 180, 72, 176, 77],
  'misc-8': [160, 4, 165, 6, 170, 8, 174, 12, 178, 16, 181, 20, 183, 25, 184, 30, 185, 36, 185, 41, 183, 47, 181, 52, 178, 56, 174, 60, 169, 63, 164, 65, 159, 67, 154, 68, 148, 68, 145, 69, 151, 70, 156, 72, 160, 75, 165, 78, 169, 82, 172, 87, 174, 92, 175, 97, 175, 103, 175, 108, 173, 114, 170, 118, 167, 123, 163, 126, 158, 129, 153, 131, 148, 133, 143, 135, 137, 136, 132, 137, 126, 138, 121, 138, 116, 138, 110, 138, 104, 138, 105, 139, 109, 142, 114, 145, 118, 149, 122, 153, 125, 157, 127, 162, 129, 168, 130, 173, 130, 178, 128, 184, 126, 188, 122, 193, 118, 196, 112, 198, 107, 199, 102, 200, 96, 200, 91, 199, 85, 198, 80, 197, 75, 195, 70, 193, 64, 191, 59, 189, 54, 187, 50, 184, 45, 182, 40, 178, 36, 175, 32, 172, 28, 168, 24, 164, 21, 159, 19, 154, 17, 149, 16, 144, 15, 138, 16, 133, 17, 127, 19, 122, 21, 117, 25, 113, 29, 109, 33, 106, 38, 104, 43, 102, 48, 100, 54, 98, 59, 98, 65, 97, 70, 96, 76, 96, 81, 95, 87, 95, 92, 95, 91, 95, 85, 94, 80, 93, 75, 92, 69, 90, 64, 88, 59, 86, 54, 84, 49, 81, 45, 78, 40, 74, 37, 70, 34, 66, 31, 61, 30, 56, 30, 50, 30, 45, 31, 39, 33, 34, 36, 30, 39, 25, 43, 21, 48, 18, 52, 15, 57, 12, 62, 10, 67, 8, 73, 7, 78, 5, 83, 4, 89, 3, 94, 2, 100, 1, 105, 1, 110, 0, 116, 0, 121, 0, 127, 0, 132, 0, 138, 1, 143, 1, 149, 2, 154, 3],
  gear: [96, 5, 93, 0, 88, 0, 82, 0, 77, 0, 71, 0, 66, 1, 64, 6, 64, 11, 64, 17, 64, 22, 64, 28, 63, 33, 58, 34, 54, 31, 50, 27, 46, 23, 42, 19, 38, 16, 33, 14, 29, 18, 25, 22, 21, 26, 17, 30, 14, 34, 16, 39, 20, 43, 24, 47, 28, 50, 32, 54, 34, 59, 32, 63, 27, 64, 21, 64, 16, 64, 10, 64, 5, 64, 0, 67, 0, 72, 0, 78, 0, 83, 0, 89, 1, 94, 6, 96, 11, 96, 17, 96, 22, 96, 28, 96, 33, 97, 34, 102, 31, 106, 27, 110, 23, 114, 19, 118, 15, 122, 14, 127, 18, 131, 22, 135, 26, 139, 30, 143, 34, 146, 39, 144, 43, 140, 46, 136, 50, 132, 54, 128, 59, 125, 63, 128, 64, 133, 64, 139, 64, 144, 64, 150, 64, 155, 67, 160, 72, 160, 78, 160, 83, 160, 89, 160, 94, 159, 96, 154, 96, 149, 96, 143, 96, 138, 96, 132, 97, 127, 102, 126, 106, 129, 110, 133, 114, 137, 118, 141, 122, 144, 127, 146, 131, 142, 135, 138, 139, 134, 143, 130, 146, 126, 144, 121, 140, 117, 136, 113, 132, 110, 128, 106, 125, 101, 128, 97, 133, 96, 139, 96, 144, 96, 150, 96, 155, 96, 159, 93, 160, 88, 160, 82, 160, 77, 160, 71, 159, 66, 154, 64, 149, 64, 143, 64, 138, 64, 132, 64, 127, 63, 126, 58, 129, 54, 133, 50, 137, 46, 140, 42, 144, 38, 146, 33, 142, 29, 138, 25, 134, 21, 130, 17, 126, 14, 121, 16, 117, 20, 113, 24, 109, 28, 106, 32, 101, 35, 96, 32, 96, 27, 96, 21, 96, 16, 96, 10],
};

// Steps 01-07 of each core ramp; 04 is the CORE color.
export const AVATAR_RAMPS = {
  pink: ['#f9f4f5', '#f4dbe0', '#f7b1c2', '#ff709c', '#de5a84', '#6c283d', '#33101b'],
  yellow: ['#fcfaf6', '#f9f0da', '#fbe0a2', '#ffca38', '#dcab15', '#6b5207', '#332603'],
  purple: ['#f5f5f9', '#e1e1f4', '#c5c2f7', '#a499ff', '#8b81df', '#413c6c', '#1d1a33'],
  green: ['#f7fcf5', '#dff9d1', '#aafb74', '#91eb4c', '#77ca31', '#376114', '#182e07'],
  orange: ['#f9f4f3', '#f4dcd5', '#f7b39f', '#ff764c', '#de6038', '#6c2b17', '#331107'],
  blue: ['#f0fdfe', '#cef9fc', '#95f3f9', '#38e8f5', '#0bc7d5', '#056067', '#032d30'],
} as const;

export type AvatarHue = keyof typeof AVATAR_RAMPS;

// Tone-on-tone pairs as [ground, shape] indexes into a ramp (0 = step 01):
// the CORE color with a shape one or two steps deeper, the inverse on step 07,
// and two lighter grounds.
const SCHEMES: ReadonlyArray<readonly [number, number]> = [[3, 4], [3, 5], [6, 3], [2, 4], [6, 4], [1, 3]];

const HUES = Object.keys(AVATAR_RAMPS) as AvatarHue[];
const SHAPE_NAMES = Object.keys(AVATAR_SHAPES) as AvatarShapeName[];

export interface GeneratedAvatar {
  hue: AvatarHue
  background: string
  /** A translucent hairline for the avatar's edge, drawn over the artwork. */
  edge: string
  shape: {
    name: AvatarShapeName
    d: string
    fill: string
    fillRule?: 'evenodd'
    /** Places the silhouette in the 100×100 avatar box. */
    transform: string
  }
}

// FNV-1a 32-bit hash, small and well distributed for short seeds.
function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  // Mix in the length so empty and short seeds still spread out.
  hash ^= input.length;
  return hash >>> 0;
}

// mulberry32, a tiny deterministic PRNG seeded from a 32-bit integer.
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A separate random stream per purpose (the salt), so the hue does not depend on
// the shape draws.
function stream(seed: string, salt: string) {
  const next = mulberry32(fnv1a(`${salt}\u0000${seed}`));
  return {
    float: (min: number, max: number) => min + (max - min) * next(),
    int: (min: number, max: number) => min + Math.floor((max - min + 1) * next()),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!,
  };
}

const round = (value: number) => Math.round(value * 100) / 100;

export interface AvatarPlacement {
  /** Where the middle of the silhouette's box lands in the 100×100 avatar. */
  x: number
  y: number
  /** Degrees. */
  rotation: number
  /** Avatar units per box unit. */
  scale: number
}

// The silhouette's outline in avatar coordinates.
function placedOutline(name: AvatarShapeName, {
  x, y, rotation, scale,
}: AvatarPlacement): [number, number][] {
  const outline = SHAPE_OUTLINES[name];
  const half = AVATAR_SHAPES[name].box / 2;
  const angle = (rotation * Math.PI) / 180;
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  const points: [number, number][] = [];
  for (let i = 0; i < outline.length; i += 2) {
    const px = outline[i]! - half;
    const py = outline[i + 1]! - half;
    points.push([x + px * cos - py * sin, y + px * sin + py * cos]);
  }
  return points;
}

// What counts as hugging an edge, in avatar units: a turning point of the
// outline that is wider than `wide` (a lobe, not a tooth; measured where the
// outline stays within `flat` of the turning point) and sits less than `gap`
// inside the edge or, for a lobe's tip, less than `crop` beyond it.
const HUG = {
  gap: 7, crop: 5, flat: 2.5, wide: 10,
};

// For each avatar edge: distance past the edge (positive outside the avatar)
// and position along it.
const EDGES: ReadonlyArray<readonly [(point: [number, number]) => number, (point: [number, number]) => number]> = [
  [(p) => -p[0], (p) => p[1]],
  [(p) => p[0] - 100, (p) => p[1]],
  [(p) => -p[1], (p) => p[0]],
  [(p) => p[1] - 100, (p) => p[0]],
];

/**
 * How many times a placed silhouette hugs an edge of the avatar: a lobe whose
 * tip stops just short of an edge or is only grazed by it, or a dip between
 * two lobes that leaves a thin sliver of ground along an edge. Both look like
 * an accident. Zero means every edge is met on purpose.
 */
export function edgeHugs(name: AvatarShapeName, placement: AvatarPlacement): number {
  const points = placedOutline(name, placement);
  const n = points.length;
  let hugs = 0;
  for (const [past, along] of EDGES) {
    const d = points.map(past);
    for (let i = 0; i < n; i++) {
      const here = d[i]!;
      const before = d[(i + n - 1) % n]!;
      const after = d[(i + 1) % n]!;
      const tip = here >= before && here > after;
      const dip = here <= before && here < after;
      if (!tip && !dip) continue;
      const position = along(points[i]!);
      if (position <= 0 || position >= 100) continue;
      // A dip beyond the edge is cropped away with the lobes around it.
      if (here <= -HUG.gap || here >= (tip ? HUG.crop : 0)) continue;
      let from = i;
      let to = i;
      for (let k = 1; k < n / 2 && Math.abs(d[(i + n - k) % n]! - here) < HUG.flat; k++) from = (i + n - k) % n;
      for (let k = 1; k < n / 2 && Math.abs(d[(i + k) % n]! - here) < HUG.flat; k++) to = (i + k) % n;
      if (Math.abs(along(points[to]!) - along(points[from]!)) > HUG.wide) hugs++;
    }
  }
  return hugs;
}

const COVERAGE_GRID = 14;

/** The share of the avatar a placed silhouette covers, sampled on a 14×14 grid. */
export function shapeCoverage(name: AvatarShapeName, placement: AvatarPlacement): number {
  const points = placedOutline(name, placement);
  const n = points.length;
  let covered = 0;
  for (let gx = 0; gx < COVERAGE_GRID; gx++) {
    for (let gy = 0; gy < COVERAGE_GRID; gy++) {
      const px = ((gx + 0.5) * 100) / COVERAGE_GRID;
      const py = ((gy + 0.5) * 100) / COVERAGE_GRID;
      let inside = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const [xi, yi] = points[i]!;
        const [xj, yj] = points[j]!;
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) covered++;
    }
  }
  return covered / (COVERAGE_GRID * COVERAGE_GRID);
}

// The search draws placements until one meets both rules. `weight` is the
// shape's own area as a share of the avatar's; with a shift this wide the
// avatar often shows one side of a much larger shape.
const PLACEMENT = {
  tries: 64, weight: [0.5, 1.6], shift: 28, coverage: [0.5, 0.75],
} as const;

const cache = new Map<string, GeneratedAvatar>();
const CACHE_LIMIT = 500;

/** Deterministically generate a brand-shape avatar (100×100 view box) from a seed. */
export function generateAvatar(seed: string): GeneratedAvatar {
  const cached = cache.get(seed);
  if (cached) return cached;

  const hue = stream(seed, 'hue').pick(HUES);
  const ramp = AVATAR_RAMPS[hue];
  const g = stream(seed, 'shapes');

  const [groundStep, shapeStep] = g.pick(SCHEMES);
  const name = g.pick(SHAPE_NAMES);
  const shape = AVATAR_SHAPES[name];

  // The first placement that hugs no edge and covers between half and three
  // quarters of the avatar: never a small shape, never a plain color square.
  // On 3,000 seeds nine found none in 64 tries and took the closest: one still
  // hugs an edge, eight sit just outside the coverage range.
  let placement: AvatarPlacement | null = null;
  let lowestCost = Infinity;
  for (let attempt = 0; attempt < PLACEMENT.tries && lowestCost > 0; attempt++) {
    const weight = g.float(PLACEMENT.weight[0], PLACEMENT.weight[1]);
    // Rounded as they are written out, so the placement checked is the one drawn.
    const candidate: AvatarPlacement = {
      scale: Math.round((100 / shape.box) * Math.sqrt(weight / SHAPE_FILL[name]) * 1000) / 1000,
      x: round(50 + g.float(-PLACEMENT.shift, PLACEMENT.shift)),
      y: round(50 + g.float(-PLACEMENT.shift, PLACEMENT.shift)),
      rotation: g.int(0, 359),
    };
    const hugs = edgeHugs(name, candidate);
    // Coverage only matters between placements that hug equally.
    const coverage = hugs ? 0 : shapeCoverage(name, candidate);
    const outside = hugs ? 1 : Math.max(0, PLACEMENT.coverage[0] - coverage, coverage - PLACEMENT.coverage[1]);
    const cost = hugs * 10 + outside;
    if (cost < lowestCost) {
      lowestCost = cost;
      placement = candidate;
    }
  }
  const {
    x, y, rotation, scale,
  } = placement!;
  const half = shape.box / 2;

  const avatar: GeneratedAvatar = {
    hue,
    background: ramp[groundStep]!,
    // Over the artwork, so it takes the avatar's own colors: it darkens them,
    // and on the dark grounds (steps 06 and 07) it lightens them instead.
    edge: groundStep >= 5 ? 'rgb(255 255 255 / 0.16)' : 'rgb(0 0 0 / 0.1)',
    shape: {
      name,
      d: shape.d,
      fill: ramp[shapeStep]!,
      ...(shape.fillRule ? { fillRule: shape.fillRule } : {}),
      transform: `translate(${x} ${y}) rotate(${rotation}) scale(${scale}) translate(-${half} -${half})`,
    },
  };
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(seed, avatar);
  return avatar;
}
