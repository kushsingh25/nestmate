"""
matching.py — /ml/match-pools router
Called by Express when GET /pools needs server-side scoring.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional, Any

router = APIRouter()


class HabitProfileInput(BaseModel):
    """User's habit profile. Accepts both camelCase (Express) and snake_case."""
    diet:           str
    smoking:        str
    drinking:       str
    cleanliness:    str
    guests:         str
    sleepSchedule:  Optional[str] = None
    sleep_schedule: Optional[str] = None
    workType:       Optional[str] = None
    work_type:      Optional[str] = None

    class Config:
        extra = "allow"


class PoolInput(BaseModel):
    id:                 str
    targetSize:         int
    aggregate:          Optional[dict[str, Any]] = {}
    preferredCoRenters: Optional[int]            = None
    currentSize:        Optional[int]            = None
    type:               Optional[str]            = None
    status:             Optional[str]            = None

    class Config:
        extra = "allow"


class MatchPoolsRequest(BaseModel):
    userProfile: HabitProfileInput
    pools:       list[PoolInput]


@router.post(
    "/match-pools",
    summary="Score and rank pools for a user",
    description=(
        "Scores each pool's aggregate habit vector against the user's profile "
        "using weighted cosine similarity + k-means cluster affinity. "
        "Returns pools sorted best-match first."
    ),
)
async def match_pools(body: MatchPoolsRequest):
    try:
        from models.match_model import rank_pools
        ranked = rank_pools(
            body.userProfile.model_dump(),
            [p.model_dump() for p in body.pools],
        )
        return {"ranked_pools": ranked}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Matching failed: {e}")